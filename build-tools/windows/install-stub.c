typedef unsigned short W;
typedef unsigned int U;
typedef void *H;
typedef struct {H process,thread;U pid,tid;} Proc;
extern U GetModuleFileNameW(H,W*,U),GetSystemDirectoryW(W*,U);
extern int MessageBoxW(H,W*,W*,U),SetEnvironmentVariableW(W*,W*),CreateProcessW(W*,W*,H,H,int,U,H,W*,H,Proc*),CloseHandle(H);
extern void ExitProcess(U);
static W filename[4096],systemDir[4096],ps[4096],cmd[16000];
static unsigned long long startup[13];
#include "easy-command.h"
void start(void){
 U n=GetModuleFileNameW(0,filename,4096);
 if(!n||n>=4096||!SetEnvironmentVariableW(L"SETTALK_SETUP_SOURCE",filename))ExitProcess(1);
 n=GetSystemDirectoryW(systemDir,4096);
 if(!n||n>=4000)ExitProcess(1);
 for(U i=0;i<n;i++)ps[i]=systemDir[i];
 W *suffix=L"\\WindowsPowerShell\\v1.0\\powershell.exe";
 while(*suffix)ps[n++]=*suffix++;
 U i=0;cmd[i++]=34;
 for(U j=0;j<n;j++)cmd[i++]=ps[j];
 cmd[i++]=34;
 for(U j=0;args[j];j++)cmd[i++]=args[j];
 startup[0]=104;
 Proc p;
 if(!CreateProcessW(ps,cmd,0,0,0,0x08000000,0,systemDir,startup,&p)){
  MessageBoxW(0,L"Windows PowerShell을 실행하지 못했어요.",L"셋톡",16);ExitProcess(1);
 }
 CloseHandle(p.thread);CloseHandle(p.process);ExitProcess(0);
}
