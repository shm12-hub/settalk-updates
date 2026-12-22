// Windows x64 GUI entry point. Run the installed boot supervisor, including its rollback path.
typedef unsigned short W;
typedef unsigned int U;
typedef void *H;
typedef struct {H process,thread;U pid,tid;} Proc;
extern U GetModuleFileNameW(H,W*,U),GetEnvironmentVariableW(W*,W*,U),WaitForSingleObject(H,U);
extern W *GetCommandLineW(void);
extern int CreateProcessW(W*,W*,H,H,int,U,H,W*,H,Proc*),CloseHandle(H),GetExitCodeProcess(H,U*),MessageBoxW(H,W*,W*,U);
extern void ExitProcess(U) __attribute__((noreturn));
static W folder[4096],node[4096],cmd[4200];
static unsigned long long startup[13];
static void fail(W *s){MessageBoxW(0,s,L"셋톡 실행 확인",16);ExitProcess(1);}
static int space(W c){return c==32||c==9;}
static W *arg(W *s,W *out){
 U i=0,quoted=0;
 while(space(*s))s++;
 while(*s&&(quoted||!space(*s))){
  if(*s==34)quoted=!quoted;
  else if(out){if(i>=4095)fail(L"Node.js 경로가 너무 깁니다.");out[i++]=*s;}
  s++;
 }
 if(out)out[i]=0;
 return s;
}
void start(void){
 U n=GetModuleFileNameW(0,folder,4096);
 if(!n||n>=4096)fail(L"설치 폴더를 찾지 못했어요.");
 while(n&&folder[n-1]!=92)n--;
 if(!n)fail(L"셋톡 설치 경로를 확인하세요.");
 folder[n]=0;
 arg(arg(GetCommandLineW(),0),node);
 if(!node[0]){
  n=GetEnvironmentVariableW(L"ProgramFiles",node,4096);
  if(!n||n>4000)fail(L"셋톡 바로가기로 실행하세요.");
  W *suffix=L"\\nodejs\\node.exe";
  while(*suffix)node[n++]=*suffix++;
  node[n]=0;
 }
 U i=0;
 while(node[i])i++;
 if(i<11||node[1]!=':'||node[2]!=92)fail(L"바로가기의 Node.js 경로를 확인하세요.");
 W *end=L"\\node.exe";
 for(U j=0;j<9;j++){
  W c=node[i-9+j];if(c>='A'&&c<='Z')c+=32;
  if(c!=end[j])fail(L"Node.js 실행 파일을 확인하세요.");
 }
 cmd[0]=34;
 for(U j=0;j<i;j++)cmd[j+1]=node[j];
 i++;cmd[i++]=34;
 W *args=L" boot.mjs";
 while(*args)cmd[i++]=*args++;
 startup[0]=104;
 Proc p;
 // CREATE_NO_WINDOW. No terminal to close accidentally while tasks are running.
 if(!CreateProcessW(node,cmd,0,0,0,0x08000000,0,folder,startup,&p))
  fail(L"Node.js 24 이상이 설치되어 있는지 확인한 뒤 셋톡을 다시 실행하세요.");
 CloseHandle(p.thread);
 U code=1;
 if(WaitForSingleObject(p.process,0xffffffff)==0)GetExitCodeProcess(p.process,&code);
 CloseHandle(p.process);
 if(code)fail(L"셋톡이 정상적으로 실행되지 않았어요. 설치 폴더의 Start-SetTalk.cmd를 실행하면 오류를 확인할 수 있어요.");
 ExitProcess(0);
}
