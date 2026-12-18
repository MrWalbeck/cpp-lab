/* Run exactly one private compiler or student process inside a kill-on-close job.
 * The Electron main process supplies the absolute executable and controlled arguments.
 * This limits lifetime, not Windows account permissions. */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <wchar.h>

static int quote(wchar_t *out, size_t *n, const wchar_t *arg) {
    /* MS CRT command-line quoting: double backslashes before quotes or the end. */
    if (*n >= 32000) return 0;
    out[(*n)++] = L'"';
    while (*arg) {
        size_t slashes = 0;
        while (*arg == L'\\') { ++slashes; ++arg; }
        if (!*arg || *arg == L'"') slashes *= 2;
        if (*arg == L'"') ++slashes;
        if (*n + slashes + 4 >= 32000) return 0;
        while (slashes--) out[(*n)++] = L'\\';
        if (*arg) out[(*n)++] = *arg++;
    }
    out[(*n)++] = L'"';
    out[(*n)++] = L' ';
    out[*n] = 0;
    return 1;
}

int wmain(int argc, wchar_t **argv) {
    if (argc < 4) return 2;
    wchar_t *end = NULL;
    unsigned long timeout = wcstoul(argv[1], &end, 10);
    if (!end || *end || !timeout || timeout > 65000) return 2;
    wchar_t command[32000]; size_t n = 0;
    for (int i = 3; i < argc; ++i) if (!quote(command, &n, argv[i])) return 2;
    HANDLE result = CreateFileW(argv[2], GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (result == INVALID_HANDLE_VALUE) return 2;
    const char *state = "unavailable";
    DWORD code = 0;
    HANDLE job = CreateJobObjectW(NULL, NULL);
    if (!job) goto done;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits)) goto done;
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX);
    STARTUPINFOW startup = {0}; PROCESS_INFORMATION child = {0};
    startup.cb = sizeof startup;
    startup.dwFlags = STARTF_USESTDHANDLES;
    startup.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    startup.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    startup.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    if (!CreateProcessW(argv[3], command, NULL, NULL, TRUE, CREATE_NO_WINDOW | CREATE_SUSPENDED, NULL, NULL, &startup, &child)) goto done;
    if (AssignProcessToJobObject(job, child.hProcess) && ResumeThread(child.hThread) != (DWORD)-1) {
        state = "runtime-error"; /* Once resumed, never mark safe for automatic rerun. */
        DWORD wait = WaitForSingleObject(child.hProcess, (DWORD) timeout);
        if (wait == WAIT_TIMEOUT) state = "timed-out";
        else if (wait == WAIT_OBJECT_0 && GetExitCodeProcess(child.hProcess, &code)) state = "exited";
    } else TerminateProcess(child.hProcess, 2);
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
 done:
    if (job) CloseHandle(job);
    char text[64]; DWORD wrote = 0;
    int bytes = snprintf(text, sizeof text, "%s %lu\n", state, (unsigned long)code);
    const int success = bytes > 0 && WriteFile(result, text, (DWORD)bytes, &wrote, NULL) && wrote == (DWORD)bytes;
    CloseHandle(result);
    return success ? 0 : 2;
}
