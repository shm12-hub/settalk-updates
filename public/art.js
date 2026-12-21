// Third-party Three.js bundle omitted for review.
const $=id=>document.getElementById(id)
let c=null,ink='#513d48',wood='#bc7650',cream='#fff3d6'
function r(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function box(x,y,w,h,color,b=ink){r(x,y,w,h,b);r(x+1,y+1,w-2,h-2,color)}
const skin=['#ffd2ae','#ffdcc2','#e9ae84','#c58a65','#ffd5bb','#f6c69c','#ffcfaa']
const hair=['#392d37','#814937','#233248','#453136','#443449','#a65c35','#2d3040']
const shirt=['#526795','#d57a82','#507d86','#526072','#8563ac','#48789e','#56649c']
function uniform(x,y,n){
 c.save();c.translate(x,y)
 box(-11,1,22,14,shirt[n]);box(-8,-1,16,8,shirt[n])
 r(-9,2,18,7,shirt[n]);r(-4,0,8,4,skin[n])
 for(let j=0;j<6;j++)r(-6+j,2+j,12-2*j,1,'#fffaf1')
 if([0,3,5,6].includes(n)){r(-2,4,4,2,'#913e4e');r(-1,6,2,5,'#913e4e')}
 else {r(-1,7,2,2,'#ffdd8d');r(-1,10,2,1,'#ffdd8d')}
 r(5,6,4,3,'#faf7e8');r(6,6,2,1,'#8c94af')
 c.restore()
}
function person(x,y,n){
 const h=hair[n],f=skin[n],dark='#302734',shine=['#604451','#a96248','#3d5065','#674738','#684866','#ca8052','#47516a'][n]
 c.save();c.translate(x,y)
 function oval(cx,cy,w,t,col){
 for(let j=-t;j<=t;j++){let k=Math.round(w*Math.sqrt(1-j*j/((t+.35)**2)));r(cx-k,cy+j,k*2+1,1,col)}
 }
 if(n===1||n===4){
 box(-13,1,27,20,h,dark);r(-11,18,23,3,h)
 if(n===1){oval(9,-6,6,6,dark);oval(9,-6,5,5,h);r(6,-10,5,2,shine);r(7,-3,6,2,'#eb9e89')}
 else{r(-13,9,3,13,h);r(10,9,4,13,h);r(-12,10,1,8,shine)}
 }
 oval(0,5,13,12,dark);oval(0,5,12,11,h)
 for(let a of [-12,9]){box(a,8,5,6,f,dark);r(a+1,10,3,2,'#d38468')}
 oval(0,9,10,10,dark);oval(0,9,9,9,f);r(-8,4,17,9,f)
 r(-5,17,11,1,'#dc956e')
 if(n===0||n===3||n===6){
 oval(-3,-2,9,5,h);r(-10,-4,10,3,h);r(-7,-7,9,2,dark);r(-6,-6,9,2,h)
 for(let j=0;j<6;j++)r(-10,1+j,12-j*2,1,h)
 r(5,0,6,4,h);r(8,4,3,2,h);r(-8,-3,8,2,shine);r(-9,-1,4,1,shine)
 }else if(n===1||n===5){
 for(let j=0;j<7;j++){r(-11,j,15-j*2,1,h);r(4+j,j,8-j,1,h)}
 r(-8,-3,10,2,shine);r(-9,-1,4,2,shine)
 if(n===5){for(let a of [-8,-3,2,7])oval(a,a===2?-4:-3,4,4,h);r(-6,-5,7,2,shine);r(1,-6,4,1,shine)}
 }else{
 r(-10,-1,21,5,h);r(-10,3,5,3,h);r(-3,3,5,2,h);r(4,3,6,3,h);r(-7,-3,7,2,shine);r(2,-3,5,2,shine)
 }
 for(let a of [-6,4]){
 r(a-1,7,4,1,h);r(a,9,2,3,dark);r(a-1,13,4,1,'#e88d79')
 }
 r(-2,15,5,1,'#913f40');r(2,14,1,1,'#913f40')
 if(n===2||n===3||n===6){
 for(let a of [-9,2]){r(a,8,8,1,dark);r(a,13,8,1,dark);r(a,8,1,5,dark);r(a+7,8,1,5,dark);r(a+1,9,1,2,'white')}
 r(-2,9,5,1,dark)
 }
 if(n===3){r(-5,16,11,2,h);r(-3,18,7,1,h);r(-6,14,2,3,h);r(5,14,2,3,h)}
 if(n===1||n===4){r(-11,13,2,2,'#ffde77');r(10,13,2,2,'#ffde77')}
 c.restore()
}
function avatar(n){let old=c,el=document.createElement('canvas');el.width=el.height=40;c=el.getContext('2d');r(0,0,40,40,['#dce4ff','#ffe3ec','#d6f2ee','#f3dfca','#e8dfff','#fff0cb','#e5e2ff'][n]);uniform(20,29,n);person(20,12,n);c=old;return el.toDataURL()}
