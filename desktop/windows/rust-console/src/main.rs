#![cfg_attr(windows, windows_subsystem = "windows")]
//! Experimental console helper. Limits native processes, not their account permissions.
mod console_text;

use console_text::ConsoleText;
use std::ffi::{OsStr, c_void};
use std::fs::{File, OpenOptions};
use std::io::{self, Seek, SeekFrom, Write};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr::{null, null_mut};
use std::time::{Duration, Instant};
use std::sync::mpsc::{self, SyncSender, TrySendError};
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::Security::SECURITY_ATTRIBUTES;
use windows_sys::Win32::Storage::FileSystem::*;
use windows_sys::Win32::System::Console::*;
use windows_sys::Win32::System::JobObjects::*;
use windows_sys::Win32::System::Pipes::*;
use windows_sys::Win32::System::Threading::*;

const MAX_PRINT: usize = 32 * 1024;
const MAX_LINE_BYTES:usize=8192;
const MAX_STDIN_BYTES:usize=200_000;
const CPU_LIMIT_TICKS: u64 = 50_000_000; // 100 ns ticks, polled kernel + user time.
const KERNEL_USER_LIMIT_TICKS: i64 = 60_000_000; // Independent Windows job user-time stop.

struct Owned(HANDLE);
impl Owned {
    fn new(handle: HANDLE) -> io::Result<Self> {
        if handle.is_null() || handle == INVALID_HANDLE_VALUE {
            Err(io::Error::last_os_error())
        } else {
            Ok(Self(handle))
        }
    }
}
// SAFETY: Owned does not share the handle or expose a borrow. Sending it to the
// sole stdin writer transfers ownership and the responsibility to close it.
unsafe impl Send for Owned {}
impl Drop for Owned {
    fn drop(&mut self) { unsafe { CloseHandle(self.0); } }
}
fn ok(result: i32) -> io::Result<()> {
    if result == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}
fn wide(s: &OsStr) -> Vec<u16> { s.encode_wide().chain([0]).collect() }
fn status(out:&mut File,name:&str,code:u32,details:Option<(usize,bool,u64)>) -> io::Result<()> {
    out.seek(SeekFrom::Start(0))?;
    out.set_len(0)?;
    if let Some((bytes,truncated,cpu_ms))=details{writeln!(out,"{name} {code} {bytes} {} {cpu_ms}",u8::from(truncated))?;}else{writeln!(out,"{name} {code}")?;}
    out.sync_data()
}
fn ticks(value: FILETIME) -> u64 { (u64::from(value.dwHighDateTime) << 32) | u64::from(value.dwLowDateTime) }
fn cpu(process: HANDLE) -> io::Result<u64> {
    unsafe {
        let (mut create, mut exit, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
        ok(GetProcessTimes(process, &mut create, &mut exit, &mut kernel, &mut user))?;
        Ok(ticks(kernel) + ticks(user))
    }
}
fn emit(console: HANDLE, data: &[u8]) -> io::Result<()> {
    let mut sent = 0;
    while sent < data.len() {
        let mut written = 0;
        unsafe { ok(WriteFile(console, data[sent..].as_ptr(), (data.len() - sent) as u32, &mut written, null_mut()))?; }
        if written == 0 { return Err(io::Error::new(io::ErrorKind::WriteZero, "console output")); }
        sent += written as usize;
    }
    Ok(())
}
fn display(console: HANDLE, data: &str) -> io::Result<()> {
    let units: Vec<u16> = data.encode_utf16().collect();
    let mut sent = 0;
    while sent < units.len() {
        let remaining = &units[sent..];
        let mut written = 0;
        // SAFETY: the console handle is open; both buffers remain live during the call.
        // Writes originate from a bounded read buffer (or a short local message).
        unsafe {
            ok(WriteConsoleW(console, remaining.as_ptr().cast(), remaining.len() as u32, &mut written, null()))?;
        }
        if written == 0 || written as usize > remaining.len() {
            return Err(io::Error::new(io::ErrorKind::WriteZero, "console text output"));
        }
        sent += written as usize;
    }
    Ok(())
}

struct ConsoleInput {
    line:String, high:Option<u16>, eof:bool, used:usize, writer:Option<SyncSender<Vec<u8>>>,
}
impl ConsoleInput {
    fn new(pipe:Owned)->Self{
        let (writer,reader)=mpsc::sync_channel::<Vec<u8>>(8);
        std::thread::spawn(move || {
            for data in reader {if emit(pipe.0,&data).is_err(){break;}}
            drop(pipe);
        });
        Self{line:String::new(),high:None,eof:false,used:0,writer:Some(writer)}
    }
    fn poll(&mut self,input:HANDLE,console:HANDLE)->io::Result<()> {
        unsafe {
            let mut events=0;
            ok(GetNumberOfConsoleInputEvents(input,&mut events))?;
            if events==0 {return Ok(());}
            let (mut records,mut read)=([INPUT_RECORD::default();32],0);
            ok(ReadConsoleInputW(input,records.as_mut_ptr(),events.min(32),&mut read))?;
            for r in records.iter().take(read as usize) {
                if u32::from(r.EventType)!=KEY_EVENT || r.Event.KeyEvent.bKeyDown==0 {continue;}
                let event=r.Event.KeyEvent;
                for _ in 0..event.wRepeatCount.max(1).min(32) {self.key(event.uChar.UnicodeChar,console)?;}
            }
        }
        Ok(())
    }
    fn key(&mut self,unit:u16,console:HANDLE)->io::Result<()> {
        if self.writer.is_none() {return Ok(());}
        match unit {
            0x0d => {
                self.high=None;
                if self.eof {
                    display(console,"^Z\r\n")?;self.writer.take();return Ok(());
                }
                let mut bytes=self.line.as_bytes().to_vec();bytes.push(b'\n');
                if self.used+bytes.len()>MAX_STDIN_BYTES {
                    display(console,"\r\n[Input limit reached]\r\n")?;self.writer.take();return Ok(());
                }
                let count=bytes.len();
                let Some(writer) = &self.writer else { return Ok(()); };
                match writer.try_send(bytes) {
                    Ok(())=>{self.used+=count;self.line.clear();display(console,"\r\n")?;}
                    Err(TrySendError::Full(_))=>{ /* keep the line for Enter once input drains */ }
                    Err(TrySendError::Disconnected(_))=>{self.writer.take();}
                }
            }
            0x08=>{
                self.high=None;
                if self.eof{self.eof=false;}
                else if self.line.pop().is_some(){display(console,"\x08 \x08")?;}
            }
            0x1a if self.line.is_empty()=>{self.eof=true;}
            0x09|0x20..=0xffff if !self.eof=>{
                let decoded=if (0xd800..=0xdbff).contains(&unit){self.high=Some(unit);None}
                 else if (0xdc00..=0xdfff).contains(&unit){self.high.take().and_then(|upper|char::decode_utf16([upper,unit]).next().and_then(Result::ok))}
                 else{self.high=None;char::from_u32(unit.into())};
                if let Some(ch)=decoded.filter(|ch|!ch.is_control()||*ch=='\t'){
                    if self.line.len()+ch.len_utf8()<=MAX_LINE_BYTES{self.line.push(ch);let mut buf=[0;4];display(console,ch.encode_utf8(&mut buf))?;}
                }
            }
            _=>{}
        }
        Ok(())
    }
}
fn finish(input: HANDLE, output: HANDLE, code: Option<u32>) {
    let message = if let Some(code)=code { format!("\r\n\r\n[Exit code {code}]\r\nPress any key to continue . . . ") }
        else { "\r\n\r\n[Program exceeded its time limit]\r\nPress any key to continue . . . ".to_owned() };
    if display(output,&message).is_err() {return;}
    unsafe {
        FlushConsoleInputBuffer(input);
        let started=Instant::now();
        while started.elapsed()<Duration::from_secs(120) && WaitForSingleObject(input,2000)!=WAIT_FAILED {
            let (mut record,mut read)=(INPUT_RECORD::default(),0);
            if PeekConsoleInputW(input,&mut record,1,&mut read)==0 {break;}
            if read>0 && ReadConsoleInputW(input,&mut record,1,&mut read)!=0 && u32::from(record.EventType)==KEY_EVENT && record.Event.KeyEvent.bKeyDown!=0 {break;}
        }
    }
}
fn session(exe: &Path, out: &mut File, budget: Duration) -> io::Result<()> {
    unsafe {
        FreeConsole();
        ok(AllocConsole())?;
        let _=SetConsoleTitleW(wide(OsStr::new("Cpp Lab - Program Console")).as_ptr());
        let _=SetConsoleCP(65001); let _=SetConsoleOutputCP(65001);
        let inherit = SECURITY_ATTRIBUTES { nLength: size_of::<SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: null_mut(), bInheritHandle: 1 };
        let input=Owned::new(CreateFileW(wide(OsStr::new("CONIN$")).as_ptr(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, null(), OPEN_EXISTING, 0, null_mut()))?;
        ok(SetConsoleMode(input.0,ENABLE_PROCESSED_INPUT|ENABLE_EXTENDED_FLAGS))?;
        let console=Owned::new(CreateFileW(wide(OsStr::new("CONOUT$")).as_ptr(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, null(), OPEN_EXISTING, 0, null_mut()))?;
        ok(SetConsoleMode(console.0,ENABLE_PROCESSED_OUTPUT|ENABLE_WRAP_AT_EOL_OUTPUT))?;
        let (mut read,mut write)=(null_mut(),null_mut());
        ok(CreatePipe(&mut read,&mut write,&inherit,0))?;
        let (read,write)=(Owned::new(read)?,Owned::new(write)?);
        ok(SetHandleInformation(read.0,HANDLE_FLAG_INHERIT,0))?;
        let (mut stdin_read,mut stdin_write)=(null_mut(),null_mut());
        ok(CreatePipe(&mut stdin_read,&mut stdin_write,&inherit,0))?;
        let (stdin_read,stdin_write)=(Owned::new(stdin_read)?,Owned::new(stdin_write)?);
        ok(SetHandleInformation(stdin_write.0,HANDLE_FLAG_INHERIT,0))?;
        let job=Owned::new(CreateJobObjectW(null(),null()))?;
        let mut limits=JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE|JOB_OBJECT_LIMIT_ACTIVE_PROCESS|JOB_OBJECT_LIMIT_PROCESS_MEMORY|JOB_OBJECT_LIMIT_JOB_TIME;
        limits.BasicLimitInformation.PerJobUserTimeLimit=KERNEL_USER_LIMIT_TICKS;
        limits.BasicLimitInformation.ActiveProcessLimit=1;
        limits.ProcessMemoryLimit=384*1024*1024;
        ok(SetInformationJobObject(job.0,JobObjectExtendedLimitInformation,(&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),size_of_val(&limits) as u32))?;
        let mut len=0;
        InitializeProcThreadAttributeList(null_mut(),1,0,&mut len);
        if len==0 {return Err(io::Error::last_os_error());}
        // The attribute list and its handle-value array must both outlive the
        // Windows attribute list owner. Keep their binding scope and drop order explicit.
        let mut attribute_storage = vec![0usize; len.div_ceil(size_of::<usize>())];
        let handles = [stdin_read.0, write.0];
        let list = attribute_storage.as_mut_ptr().cast();
        ok(InitializeProcThreadAttributeList(list,1,0,&mut len))?;
        struct AttributeList(*mut c_void);
        impl Drop for AttributeList {fn drop(&mut self){unsafe{DeleteProcThreadAttributeList(self.0)}}}
        let _attribute=AttributeList(list);
        ok(UpdateProcThreadAttribute(list,0,PROC_THREAD_ATTRIBUTE_HANDLE_LIST as usize,handles.as_ptr().cast(),size_of_val(&handles),null_mut(),null_mut()))?;
        let mut si=STARTUPINFOEXW::default();
        si.StartupInfo.cb=size_of_val(&si) as u32;
        si.StartupInfo.dwFlags=STARTF_USESTDHANDLES;
        si.StartupInfo.hStdInput=stdin_read.0;
        si.StartupInfo.hStdOutput=write.0;
        si.StartupInfo.hStdError=write.0;
        si.lpAttributeList=list;
        let mut proc=PROCESS_INFORMATION::default();
        let path=wide(exe.as_os_str());
        let mut command=vec![u16::from(b'"')];command.extend_from_slice(&path[..path.len()-1]);command.extend([u16::from(b'"'),0]);
        ok(CreateProcessW(path.as_ptr(),command.as_mut_ptr(),null(),null(),1,CREATE_SUSPENDED|DETACHED_PROCESS|EXTENDED_STARTUPINFO_PRESENT,null(),null(),&si.StartupInfo,&mut proc))?;
        let (process,thread)=(Owned::new(proc.hProcess)?,Owned::new(proc.hThread)?);
        if let Err(e)=ok(AssignProcessToJobObject(job.0,process.0)){TerminateProcess(process.0,2);return Err(e);}
        // Write the irreversible boundary before resuming, so the app never re-runs an uncertain program.
        status(out,"started",0,None)?;
        if ResumeThread(thread.0)==u32::MAX {return Err(io::Error::last_os_error());}
        drop(_attribute); // Release FFI references before dropping the inherited handles.
        drop(write);drop(stdin_read);
        let mut keys=ConsoleInput::new(stdin_write);
        let (started,mut printed,mut truncated)=(Instant::now(),0,false);
        let mut tail=[0u8;4096];
        let mut utf8=ConsoleText::default();
        let mut code=0;
        let mut cpu_ticks=0;
        let timed_out=loop {
            let wait=WaitForSingleObject(process.0,15);
            if wait==WAIT_FAILED {return Err(io::Error::last_os_error());}
            let mut avail=0;
            let has=PeekNamedPipe(read.0,null_mut(),0,null_mut(),&mut avail,null_mut())!=0;
            if has && avail>0 {
                let mut count=0;
                ok(ReadFile(read.0,tail.as_mut_ptr(),avail.min(tail.len() as u32),&mut count,null_mut()))?;
                let keep=(count as usize).min(MAX_PRINT-printed);
                utf8.write(&tail[..keep], |text| display(console.0, text))?;printed+=keep;truncated|=keep<count as usize;
            }
            cpu_ticks=cpu_ticks.max(cpu(process.0)?);
            if wait==WAIT_OBJECT_0 && (!has||avail==0) {
                ok(GetExitCodeProcess(process.0,&mut code))?;
                break code==ERROR_NOT_ENOUGH_QUOTA&&cpu_ticks>=CPU_LIMIT_TICKS;
            }
            keys.poll(input.0,console.0)?;
            if started.elapsed()>=budget||cpu_ticks>=CPU_LIMIT_TICKS {
                ok(TerminateJobObject(job.0,124))?;break true;
            }
        };
        drop(job);drop(keys);
        utf8.finish(truncated, |text| display(console.0, text))?;
        if truncated {let _=display(console.0,"\r\n[Output truncated after 32 KiB]\r\n");}
        let cpu_ms=cpu_ticks.max(cpu(process.0).unwrap_or(0))/10_000;
        status(out,if timed_out{"timed-out"}else{"exited"},code,Some((printed,truncated,cpu_ms)))?;
        finish(input.0,console.0,if timed_out{None}else{Some(code)});
        Ok(())
    }
}
fn main() -> io::Result<()> {
    let args:Vec<_>=std::env::args_os().collect();
    if args.len()!=4 {return Err(io::Error::new(io::ErrorKind::InvalidInput,"usage: helper millis status-file absolute-exe"));}
    let ms=args[1].to_str().and_then(|text|text.parse::<u64>().ok()).filter(|ms|*ms>0&&*ms<=180_000).ok_or(io::ErrorKind::InvalidInput)?;
    let exe=Path::new(&args[3]);
    if !exe.is_absolute()||exe.extension().and_then(OsStr::to_str)!=Some("exe") {return Err(io::ErrorKind::InvalidInput.into());}
    let mut out=OpenOptions::new().write(true).create_new(true).open(&args[2])?;
    status(&mut out,"unavailable",0,None)?;
    session(exe,&mut out,Duration::from_millis(ms))
}
