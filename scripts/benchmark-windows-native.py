"""Measure fixed, trusted C++ samples on Windows (or under explicitly configured Wine)."""
import argparse, statistics, subprocess, sys, tempfile, time
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--clang',type=Path,required=True)
p.add_argument('--gcc',type=Path,required=True)
p.add_argument('--wine',type=Path)
p.add_argument('--runs',type=int,default=5)
p.add_argument('--compat-single-thread-link',action='store_true',help='Use one LLD linker thread for older Wine compatibility')
a=p.parse_args()
launcher=[str(a.wine.resolve())] if a.wine else []
if not (a.wine or sys.platform=='win32'):
    p.error('Specify Windows or a Wine executable.')
print('Wine compatibility host' if a.wine else 'Native Windows host', flush=True)
base='''#include <iostream>
using namespace std;
int main(){int n=0;cin>>n;cout<<"Sum = "<<n+VALUE<<"\\n";}
'''
general='''#include <algorithm>
#include <map>
#include <numeric>
#include <string>
#include <vector>
#include <iostream>
using namespace std;
int main(){map<string, vector<int>> table{{"course",{VALUE,2,3}}};auto &v=table["course"];sort(v.begin(),v.end());cout<<accumulate(v.begin(), v.end(), 0)<<"\\n";}
'''
with tempfile.TemporaryDirectory(prefix='cpplab-toolchain-qa-') as tmp:
    cwd=Path(tmp)
    def run(command,input_text=""):
        (cwd/"stdin.txt").write_text(input_text)
        with (cwd/"stdin.txt").open("rb") as stdin, (cwd/"stdout.txt").open("wb") as stdout, (cwd/"stderr.txt").open("wb") as stderr:
            result=subprocess.run(command,cwd=cwd,timeout=20,stdin=stdin,stdout=stdout,stderr=stderr)
        if result.returncode: raise RuntimeError((command,result.returncode,(cwd/"stderr.txt").read_text(errors="replace")))
        return (cwd/"stdout.txt").read_text()
    for label,compiler in [('LLVM-MinGW',a.clang),('WinLibs GCC',a.gcc)]:
        command=[*launcher,str(compiler.resolve()),*(['-Wl,--threads=1'] if label=='LLVM-MinGW' and a.compat_single_thread_link else []),'-std=c++17','-static','-O0','main.cpp','-o','program.exe']
        for kind,snippet in [('iostream',base),('STL',general)]:
            times=[]; runs=[]
            for i in range(a.runs):
                n=i+5
                (cwd/'main.cpp').write_text(snippet.replace('VALUE',str(n)),encoding='utf-8')
                t=time.perf_counter(); run(command); times.append(round((time.perf_counter()-t)*1000))
                t=time.perf_counter(); result=run([*launcher,str(cwd/'program.exe')],'10\n'); runs.append(round((time.perf_counter()-t)*1000))
                assert result.strip()==(f'Sum = {10+n}' if kind=='iostream' else str(5+n)),result
            print(label,kind,'compile ms',times,'median',statistics.median(times),'first',times[0],'run ms',runs,flush=True)
