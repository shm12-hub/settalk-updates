// Orthographic fallback for WebViews without graphics acceleration.
// Cache the static depth buffer so activity only redraws people.
function softwareOffice(canvas,T){
 const ctx=canvas.getContext('2d'),box=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,9,7),cylinder=new T.CylinderGeometry(1,1,1,12)
 let W,H,pixels,depth,frame,background,baseZ,previous=''
 const vp=new T.Matrix4(),matrix=new T.Matrix4(),point=new T.Vector3()
 function setSize(w,h){
  const ratio=Math.min(1.5,Math.sqrt(2200000/(w*h)))
  W=canvas.width=Math.round(w*ratio);H=canvas.height=Math.round(h*ratio)
  frame=ctx.createImageData(W,H);pixels=new Uint32Array(frame.data.buffer);depth=new Float32Array(W*H);previous=''
 }
 function triangle(a,b,c,color,pane){
  const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,det=dx*ey-dy*ex
  if(det>=-.005)return
  const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(W-1,Math.floor(Math.max(a.x,b.x,c.x)))
  const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))),y1=Math.min(H-1,Math.floor(Math.max(a.y,b.y,c.y)))
  const dz=b.z-a.z,ez=c.z-a.z,nx=dy*ez-dz*ey,ny=dz*ex-dx*ez
  const shade=.77+.26*(.34*nx+.48*ny-det)/Math.hypot(nx,ny,det)
  const rgb=0xff000000|Math.min(255,(color>>16)*shade)|Math.min(255,((color>>8)&255)*shade)<<8|Math.min(255,(color&255)*shade)<<16
  for(let y=y0;y<=y1;y++){
   let u=((x0-a.x)*ey-(y-a.y)*ex)/det,v=((y-a.y)*dx-(x0-a.x)*dy)/det
   for(let x=x0,k=y*W+x;x<=x1;x++,k++,u+=ey/det,v-=dy/det){
    if(u<-.00001||v<-.00001||u+v>1.00001)continue
    const z=a.z+u*dz+v*ez
    if(z<depth[k]){depth[k]=z;if(pane){
     const tx=Math.min(599,Math.max(0,Math.floor(a.tx+u*(b.tx-a.tx)+v*(c.tx-a.tx))))
     const ty=Math.min(299,Math.max(0,Math.floor(a.ty+u*(b.ty-a.ty)+v*(c.ty-a.ty))))
     pixels[k]=pane[ty*600+tx]
    }else pixels[k]=rgb}
   }
  }
 }
 const verts=[]
 function draw(root){
  root.traverseVisible(o=>{
   const geo=o.userData.geo,windowPane=skies.includes(o.material?.map)
   if(!geo&&!windowPane)return
   const mesh=windowPane?o.geometry:geo===ballGeo?sphere:geo===cylGeo?cylinder:box
   let pane
   if(windowPane){
    const tex=o.material.map
    if(tex.userData.minute!==skyMinute){
     tex.userData.minute=skyMinute
     tex.userData.pixels=new Uint32Array(tex.image.getContext('2d').getImageData(0,0,600,300).data.buffer)
    }
    pane=tex.userData.pixels
   }
   matrix.multiplyMatrices(vp,o.matrixWorld)
   if(mesh===box)matrix.scale(point.set(geo.parameters.width,geo.parameters.height,geo.parameters.depth))
   const pos=mesh.attributes.position,index=mesh.index.array,color=windowPane?0x9adbf3:o.userData.color.getHex()
   for(let i=0;i<pos.count;i++){
    const p=verts[i]??=new T.Vector3()
    if(windowPane){p.tx=600*mesh.attributes.uv.getX(i);p.ty=300*(1-mesh.attributes.uv.getY(i))}
    p.fromBufferAttribute(pos,i).applyMatrix4(matrix)
    p.x=(p.x+1)*W/2;p.y=(1-p.y)*H/2;p.z*=W*1.9
   }
   for(let j=0;j<index.length;j+=3)triangle(verts[index[j]],verts[index[j+1]],verts[index[j+2]],color,pane)
  })
 }
 return {setSize,setPixelRatio(){},render(scene,camera){
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const key=skyMinute+":"+identity+vp.elements.join(',')
  if(key!==previous){
   previous=key;pixels.fill(0);depth.fill(Infinity);draw(furnishing)
   background=pixels.slice();baseZ=depth.slice()
  }else{pixels.set(background);depth.set(baseZ)}
  draw(cast);ctx.putImageData(frame,0,0)
 }}
}
