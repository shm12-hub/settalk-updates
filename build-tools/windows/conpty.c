// x64, no shell or CRT. Exit 125 is reserved for pre-launch fallback.
typedef unsigned int U;
typedef unsigned short W;
typedef unsigned long long N;
typedef void *H;
typedef struct { H process,thread; U pid,tid; } Process;
typedef struct { U size; char rest[100]; H attributes; } Startup;
_Static_assert(sizeof(Startup)==112,"STARTUPINFOEXW");
extern H GetModuleHandleW(W*),GetProcAddress(H,char*),GetStdHandle(U);
extern W *GetCommandLineW(void);
extern int CreatePipe(H*,H*,H,U),ReadFile(H,H,U,U*,H),WriteFile(H,H,U,U*,H),CloseHandle(H);
extern H CreateThread(H,N,U(*)(H),H,U,H);
extern U WaitForSingleObject(H,U),GetEnvironmentVariableW(W*,W*,U);
extern int InitializeProcThreadAttributeList(H,U,U,N*),UpdateProcThreadAttribute(H,U,N,H,N,H,H);
extern int CreateProcessW(W*,W*,H,H,int,U,H,W*,Startup*,Process*),GetExitCodeProcess(H,U*);
extern void ExitProcess(U) __attribute__((noreturn));
extern int SetStdHandle(U,H);
static H reader,parentOutput;
static Startup info;
static N list[512];
static W exe[32768];
static U drain(H unused){
 (void)unused;
 char data[2048];U n,w;
 while(ReadFile(reader,data,sizeof(data),&n,0)&&n){
  for(U i=0;i<n;i+=w)
   if(!WriteFile(parentOutput,data+i,n-i,&w,0)||!w)ExitProcess(1);
 }
 return 0;
}
void start(void){
 H kernel=GetModuleHandleW(L"kernel32.dll"),in,writer,output,console;
 int (*openConsole)(U,H,H,U,H*)=GetProcAddress(kernel,"CreatePseudoConsole");
 void (*closeConsole)(H)=GetProcAddress(kernel,"ClosePseudoConsole");
 U length=GetEnvironmentVariableW(L"SETTALK_CHECK_NODE",exe,32768);
 if(!length||length>=32768||!openConsole||!closeConsole)ExitProcess(125);
 // Drop only the helper name. Preserve libuv's Windows quoting of the entire approved argv.
 W *cmd=GetCommandLineW();int quoted=0;
 while(*cmd&&(quoted||(*cmd!=' '&&*cmd!='\t'))){if(*cmd=='"')quoted=!quoted;cmd++;}
 while(*cmd==' '||*cmd=='\t')cmd++;
 if(!*cmd||!CreatePipe(&in,&writer,0,0)||!CreatePipe(&reader,&output,0,0))ExitProcess(125);
 if(openConsole((60u<<16)|512u,in,output,0,&console)!=0)ExitProcess(125);

 N size=0;
 InitializeProcThreadAttributeList(0,1,0,&size);
 if(!size||size>sizeof(list)||!InitializeProcThreadAttributeList(list,1,0,&size)||
    !UpdateProcThreadAttribute(list,0,0x20016,console,sizeof(H),0,0))ExitProcess(125);
 info.size=sizeof(info);info.attributes=list;
 // Keep the outer Node pipe in the relay only. The console client must get
 // fresh standard handles from the pseudoconsole, not the parent's pipes.
 parentOutput=GetStdHandle(-11);
 if(!SetStdHandle(-10,0)||!SetStdHandle(-11,0)||!SetStdHandle(-12,0))ExitProcess(125);
 H thread=CreateThread(0,0,drain,0,0,0);
 if(!thread)ExitProcess(125);
 Process p;
 if(!CreateProcessW(exe,cmd,0,0,0,0x80000,0,0,&info,&p))ExitProcess(125);
 CloseHandle(in);CloseHandle(output);CloseHandle(p.thread);
 U result=1;
 if(WaitForSingleObject(p.process,~0u)==0)GetExitCodeProcess(p.process,&result);
 CloseHandle(p.process);
 closeConsole(console);CloseHandle(writer);
 if(WaitForSingleObject(thread,3000)!=0)ExitProcess(1);
 ExitProcess(result?1:0);
}
