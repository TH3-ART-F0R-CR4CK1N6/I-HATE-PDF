pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const $=id=>document.getElementById(id);const canvas=$("page-canvas"),overlay=$("overlay"),ctx=overlay.getContext("2d");
let sourceFile=null,pdfDoc=null,pages=[],active=0,zoom=1,tool="select",drawing=null,selected=null,undoStack=[],redoStack=[],pendingImage=null,pendingText=null;
const clone=v=>JSON.parse(JSON.stringify(v));
function toast(s){const t=$("toast");t.textContent=s;t.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),2600)}
function snapshot(){undoStack.push(clone(pages));if(undoStack.length>40)undoStack.shift();redoStack=[];historyButtons()}
function historyButtons(){$("undo").disabled=!undoStack.length;$("redo").disabled=!redoStack.length}
function restore(stack,other){if(!stack.length)return;other.push(clone(pages));pages=stack.pop();selected=null;historyButtons();renderAll()}
function setTool(t){tool=t;document.querySelectorAll("[data-tool]").forEach(b=>b.classList.toggle("active",b.dataset.tool===t));$("selection-status").textContent="Herramienta: "+({select:"Seleccionar","edit-original":"Editar texto original",text:"Texto",highlight:"Resaltar",pen:"Firma / lápiz",line:"Línea",rect:"Rectángulo",ellipse:"Elipse",image:"Imagen"}[t]||t);overlay.style.cursor=t==="select"?"default":(t==="text"||t==="edit-original")?"text":"crosshair"}
function activePage(){return pages[active]}
function enable(on){["download","original-preview","rotate-left","rotate-right","delete-page","delete-annotation","zoom-in","zoom-out"].forEach(id=>$(id).disabled=!on)}
$("pdf-file").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;if(f.type!=="application/pdf"&&!f.name.toLowerCase().endsWith(".pdf")){toast("Selecciona un archivo PDF.");return}try{sourceFile=f;pdfDoc=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise;pages=Array.from({length:pdfDoc.numPages},(_,i)=>({original:i,rotation:0,deleted:false,annotations:[]}));active=0;undoStack=[];redoStack=[];selected=null;$("file-name").textContent=f.name;$("page-stage").hidden=false;document.querySelector(".welcome").hidden=true;enable(true);await renderAll();historyButtons();toast("PDF cargado. Ya puedes editarlo.")}catch(err){toast("No se pudo abrir el PDF: "+err.message)}});
async function renderPage(index,target,thumb=false){const p=await pdfDoc.getPage(pages[index].original+1);const base=p.getViewport({scale:1,rotation:pages[index].rotation});let s=thumb?Math.min(180/base.width,220/base.height):Math.min(($("canvas-wrap").clientWidth-100)/base.width,($("canvas-wrap").clientHeight-80)/base.height,1.8)*zoom;s=Math.max(.25,Math.min(s,2.8));const vp=p.getViewport({scale:s,rotation:pages[index].rotation});target.width=Math.round(vp.width);target.height=Math.round(vp.height);target.style.width=vp.width+"px";target.style.height=vp.height+"px";await p.render({canvasContext:target.getContext("2d"),viewport:vp}).promise;if(!thumb){$("zoom-label").textContent=Math.round(s*100)+"%";overlay.width=target.width;overlay.height=target.height;overlay.style.width=target.style.width;overlay.style.height=target.style.height;drawAnnotations()}}
async function renderAll(){const box=$("thumbs");box.innerHTML="";for(let i=0;i<pages.length;i++){const pg=pages[i],el=document.createElement("div");el.className="thumb"+(i===active?" active":"");el.draggable=true;el.dataset.index=i;el.hidden=pg.deleted;const c=document.createElement("canvas");await renderPage(i,c,true);const label=document.createElement("div");label.className="thumb-label";label.textContent="Página "+(i+1);const actions=document.createElement("div");actions.className="thumb-actions";actions.innerHTML='<button type="button" data-act="left" title="Girar a la izquierda">↶</button><button type="button" data-act="right" title="Girar a la derecha">↷</button><button type="button" data-act="delete" title="Eliminar página">✕</button>';el.append(c,label,actions);el.setAttribute("role","button");el.setAttribute("tabindex","0");el.setAttribute("aria-label","Seleccionar página "+(i+1));el.addEventListener("click",()=>{active=i;selected=null;renderCurrent()});el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();active=i;selected=null;renderCurrent()}});actions.addEventListener("click",e=>{e.stopPropagation();const a=e.target.dataset.act;if(a==="left"||a==="right"){snapshot();pg.rotation=(pg.rotation+(a==="left"?270:90))%360;renderCurrent()}if(a==="delete")deletePage(i)});el.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",String(i));e.dataTransfer.effectAllowed="move"});el.addEventListener("dragover",e=>{e.preventDefault();el.classList.add("drag-over")});el.addEventListener("dragleave",()=>el.classList.remove("drag-over"));el.addEventListener("drop",e=>{e.preventDefault();el.classList.remove("drag-over");const from=Number(e.dataTransfer.getData("text/plain")),to=i;if(from===to||!Number.isInteger(from))return;snapshot();const [item]=pages.splice(from,1);pages.splice(to,0,item);active=to;selected=null;renderAll()});box.append(el)}await renderCurrent()}
async function renderCurrent(){if(!pages.length||pages.every(p=>p.deleted)){ $("page-stage").hidden=true;$("page-counter").textContent="Sin páginas";return}if(!pages[active]||pages[active].deleted)active=pages.findIndex(p=>!p.deleted);$("page-stage").hidden=false;await renderPage(active,canvas);updateEditStatus();$("page-counter").textContent="Página "+(active+1)+" de "+pages.length+" · "+pages.filter(p=>!p.deleted).length+" visibles";document.querySelectorAll(".thumb").forEach((el,i)=>el.classList.toggle("active",i===active));$("thumbs").querySelectorAll(".thumb").forEach((el,i)=>el.hidden=pages[i].deleted);updateSelection()}
function deletePage(i){if(pages.filter(p=>!p.deleted).length<=1){toast("El documento debe conservar al menos una página.");return}snapshot();pages[i].deleted=true;if(active===i)active=pages.findIndex(p=>!p.deleted);renderAll()}
function color(){return $("color").value}function width(){return Number($("width").value)}function point(e){const r=overlay.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
function drawAnnotations(){ctx.clearRect(0,0,overlay.width,overlay.height);const anns=activePage()?.annotations||[];anns.forEach((a,i)=>{ctx.save();ctx.strokeStyle=a.color||"#e53950";ctx.fillStyle=a.color||"#e53950";ctx.lineWidth=(a.width||3)*overlay.width/900;ctx.lineCap="round";ctx.lineJoin="round";ctx.globalAlpha=a.type==="highlight"?(a.opacity||.35):1;if(a.type==="text"){ctx.font="bold "+(a.fontSize||18)*overlay.width/900+"px Arial";ctx.fillText(a.text,a.x*overlay.width,a.y*overlay.height)}else if(a.type==="image"&&a.data){const im=new Image();im.onload=()=>{ctx.drawImage(im,a.x*overlay.width,a.y*overlay.height,(a.w||.22)*overlay.width,(a.h||.16)*overlay.height)};im.src=a.data}else if(a.type==="pen"||a.type==="highlight"){ctx.beginPath();(a.points||[]).forEach((p,j)=>j?ctx.lineTo(p.x*overlay.width,p.y*overlay.height):ctx.moveTo(p.x*overlay.width,p.y*overlay.height));ctx.stroke()}else if(a.type==="line"){ctx.beginPath();ctx.moveTo(a.x*overlay.width,a.y*overlay.height);ctx.lineTo(a.x2*overlay.width,a.y2*overlay.height);ctx.stroke()}else if(a.type==="rect"){ctx.strokeRect(a.x*overlay.width,a.y*overlay.height,(a.x2-a.x)*overlay.width,(a.y2-a.y)*overlay.height)}else if(a.type==="ellipse"){ctx.beginPath();ctx.ellipse((a.x+a.x2)/2*overlay.width,(a.y+a.y2)/2*overlay.height,Math.abs(a.x2-a.x)*overlay.width/2,Math.abs(a.y2-a.y)*overlay.height/2,0,0,Math.PI*2);ctx.stroke()}ctx.restore();if(i===selected){const b=bounds(a);ctx.save();ctx.strokeStyle="#2775e8";ctx.lineWidth=1.5;ctx.setLineDash([5,4]);ctx.strokeRect(b.x*overlay.width,b.y*overlay.height,b.w*overlay.width,b.h*overlay.height);ctx.restore()}})}
function bounds(a){if(a.type==="pen"||a.type==="highlight"){const ps=a.points||[];if(!ps.length)return{x:a.x,y:a.y,w:.02,h:.02};const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);return{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(.02,Math.max(...xs)-Math.min(...xs)),h:Math.max(.02,Math.max(...ys)-Math.min(...ys))}}if(a.type==="image")return{x:a.x,y:a.y,w:a.w||.22,h:a.h||.16};return{x:Math.min(a.x,a.x2??a.x),y:Math.min(a.y,a.y2??a.y),w:Math.max(.025,Math.abs((a.x2??a.x)-a.x)),h:Math.max(.025,Math.abs((a.y2??a.y)-a.y))}}
function updateSelection(){$("delete-annotation").disabled=selected===null}
function hitTest(p){const anns=activePage().annotations;for(let i=anns.length-1;i>=0;i--){const b=bounds(anns[i]);if(p.x>=b.x-.015&&p.x<=b.x+b.w+.015&&p.y>=b.y-.015&&p.y<=b.y+b.h+.015)return i}return null}
overlay.addEventListener("pointerdown",e=>{if(!pdfDoc)return;const p=point(e);if(tool==="edit-original")return;if(tool==="select"){selected=hitTest(p);if(selected!==null){snapshot();drawing={mode:"move",start:p,ann:activePage().annotations[selected],before:clone(activePage().annotations[selected])};overlay.setPointerCapture(e.pointerId)}drawAnnotations();updateSelection();return}if(tool==="text"){pendingText=$("annotation-text").value.trim();if(!pendingText){$("text-dialog").hidden=false;$("annotation-text").focus();return}snapshot();activePage().annotations.push({type:"text",text:pendingText,x:p.x,y:p.y,color:color(),fontSize:Number($("font-size").value)});selected=activePage().annotations.length-1;drawAnnotations();updateSelection();return}if(tool==="image"){if(!pendingImage){$("image-file").click();return}snapshot();const iw=.25,ih=Math.min(.4,iw*(pendingImage.aspect||.72)*(overlay.width/overlay.height));activePage().annotations.push({type:"image",data:pendingImage.data,x:p.x,y:p.y,w:iw,h:ih});selected=activePage().annotations.length-1;pendingImage=null;setTool("select");drawAnnotations();updateSelection();return}snapshot();drawing={mode:"new",start:p,current:p,type:tool};overlay.setPointerCapture(e.pointerId)});
overlay.addEventListener("pointermove",e=>{if(!drawing)return;const p=point(e);if(drawing.mode==="move"){const dx=p.x-drawing.start.x,dy=p.y-drawing.start.y,orig=drawing.before,a=drawing.ann;if(a.type==="pen"||a.type==="highlight")a.points=orig.points.map(q=>({x:q.x+dx,y:q.y+dy}));else{a.x=(orig.x||0)+dx;a.y=(orig.y||0)+dy;if(orig.x2!==undefined){a.x2=orig.x2+dx;a.y2=orig.y2+dy}}if(a.type==="image"){a.x=orig.x+dx;a.y=orig.y+dy}}else{drawing.current=p;if(drawing.type==="pen"||drawing.type==="highlight"){if(!drawing.ann){drawing.ann={type:drawing.type,points:[drawing.start],color:color(),width:width(),opacity:Number($("opacity").value)/100};activePage().annotations.push(drawing.ann)}else{drawing.ann.points.push(p)}} }drawAnnotations();if(drawing.mode==="new"&&["line","rect","ellipse"].includes(drawing.type)){const a={type:drawing.type,x:drawing.start.x,y:drawing.start.y,x2:p.x,y2:p.y,color:color(),width:width(),opacity:Number($("opacity").value)/100};paintPreview(a)}});
function paintPreview(a){ctx.save();ctx.strokeStyle=a.color;ctx.lineWidth=a.width*overlay.width/900;ctx.setLineDash([4,3]);if(a.type==="line"){ctx.beginPath();ctx.moveTo(a.x*overlay.width,a.y*overlay.height);ctx.lineTo(a.x2*overlay.width,a.y2*overlay.height);ctx.stroke()}else if(a.type==="rect")ctx.strokeRect(a.x*overlay.width,a.y*overlay.height,(a.x2-a.x)*overlay.width,(a.y2-a.y)*overlay.height);else{ctx.beginPath();ctx.ellipse((a.x+a.x2)/2*overlay.width,(a.y+a.y2)/2*overlay.height,Math.abs(a.x2-a.x)*overlay.width/2,Math.abs(a.y2-a.y)*overlay.height/2,0,0,Math.PI*2);ctx.stroke()}ctx.restore()}
overlay.addEventListener("pointerup",e=>{if(!drawing)return;const p=point(e),d=drawing;if(d.mode==="new"){if(d.type==="pen"||d.type==="highlight"){if(!d.ann){d.ann={type:d.type,points:[d.start,p],color:color(),width:width(),opacity:Number($("opacity").value)/100};activePage().annotations.push(d.ann)}selected=activePage().annotations.length-1}else if(["line","rect","ellipse"].includes(d.type)){activePage().annotations.push({type:d.type,x:d.start.x,y:d.start.y,x2:p.x,y2:p.y,color:color(),width:width(),opacity:Number($("opacity").value)/100});selected=activePage().annotations.length-1}}drawing=null;drawAnnotations();updateSelection()});
$("delete-annotation").onclick=()=>{if(selected===null)return;snapshot();activePage().annotations.splice(selected,1);selected=null;drawAnnotations();updateSelection()};
document.querySelectorAll("[data-tool]").forEach(b=>b.addEventListener("click",()=>setTool(b.dataset.tool)));
$("add-image").onclick=()=>{setTool("image");$("image-file").click()};$("image-file").onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!["image/png","image/jpeg"].includes(f.type)){toast("Usa una imagen PNG o JPG.");return}if(f.size>5*1024*1024){toast("La imagen debe pesar menos de 5 MB.");return}const reader=new FileReader();reader.onload=()=>{const probe=new Image();probe.onload=()=>{pendingImage={data:reader.result,aspect:probe.naturalHeight/Math.max(1,probe.naturalWidth)};setTool("image");toast("Imagen lista. Haz clic en la página para insertarla.")};probe.src=reader.result};reader.readAsDataURL(f);e.target.value=""};
$("place-text").onclick=()=>{pendingText=$("annotation-text").value.trim();if(!pendingText){toast("Escribe algo de texto.");return}$("text-dialog").hidden=true;setTool("text");toast("Haz clic en el documento para colocar el texto.")};$("close-dialog").onclick=$("cancel-text").onclick=()=>{$("text-dialog").hidden=true};
$("undo").onclick=()=>restore(undoStack,redoStack);$("redo").onclick=()=>restore(redoStack,undoStack);
$("rotate-left").onclick=()=>{snapshot();activePage().rotation=(activePage().rotation+270)%360;renderCurrent()};$("rotate-right").onclick=()=>{snapshot();activePage().rotation=(activePage().rotation+90)%360;renderCurrent()};$("delete-page").onclick=()=>deletePage(active);$("zoom-in").onclick=()=>{zoom=Math.min(2.5,zoom+.15);renderCurrent()};$("zoom-out").onclick=()=>{zoom=Math.max(.5,zoom-.15);renderCurrent()};
$("width").oninput=()=> $("width-value").textContent=$("width").value;$("opacity").oninput=()=> $("opacity-value").textContent=$("opacity").value+"%";
$("download").onclick=async()=>{if(!sourceFile)return;const fd=new FormData();fd.append("file",sourceFile);fd.append("operations",JSON.stringify(pages));const b=$("download");b.disabled=true;b.textContent="Preparando PDF…";try{const res=await fetch("/api/editor/save",{method:"POST",body:fd});if(!res.ok){let j={};try{j=await res.json()}catch(_){}throw Error(j.error||"No se pudo guardar el PDF")}const blob=await res.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="documento_editado.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("PDF editado descargado correctamente.")}catch(e){toast(e.message)}finally{b.disabled=false;b.textContent="Descargar PDF"}};
window.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();restore(redoStack,undoStack)}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();restore(e.shiftKey?redoStack:undoStack,e.shiftKey?undoStack:redoStack)}if(e.key==="Escape"){$("text-dialog").hidden=true;$("original-dialog").hidden=true;}if(e.key==="Delete"&&selected!==null&&$("text-dialog").hidden&&$("original-dialog").hidden)$("delete-annotation").click()});
window.addEventListener("resize",()=>{if(pdfDoc)renderCurrent()});
setTool("select");
function updateEditStatus(){
 const n=activePage()?.textEdits?.length||0;
 $("original-status").textContent=n? n+" cambios de texto pendientes; vista previa al pulsar Previsualizar.":"Doble clic sobre el texto original para editar.";
}
const originalCache=new WeakMap();
async function getOriginalSpans(file,index){
 let map=originalCache.get(file);if(!map){map=new Map();originalCache.set(file,map)}
 if(!map.has(index)){
  const fd=new FormData();fd.append("file",file);fd.append("page",String(index));
  const res=await fetch("/api/editor/text",{method:"POST",body:fd});
  const data=await res.json();if(!res.ok)throw Error(data.error||"No se pudo leer el texto");
  map.set(index,data.spans);
 }
 return map.get(index);
}
overlay.addEventListener("dblclick",async e=>{
 if(!sourceFile||!activePage()||!["select","edit-original"].includes(tool))return;
 const page=activePage(),file=sourceFile,pt=point(e);
 try{
  const p=await pdfDoc.getPage(page.original+1);
  const vp=p.getViewport({scale:1,rotation:page.rotation});
  const [x,y]=vp.convertToPdfPoint(pt.x*vp.width,pt.y*vp.height);
  if(p.view[0]!==0||p.view[1]!==0||p.rotate!==0||page.rotation!==0){toast("La edición de texto requiere una página sin rotación ni recorte desplazado.");return}
  const spans=await getOriginalSpans(file,page.original);
  if(file!==sourceFile||page!==activePage())return;
  const py=p.view[3]-y;
  const index=spans.findIndex(s=>x>=s.bbox[0]&&x<=s.bbox[2]&&py>=s.bbox[1]&&py<=s.bbox[3]);
  if(index<0){toast("No se detectó texto editable. Los escaneos requieren OCR.");return}
  const s=spans[index],prev=page.textEdits?.find(v=>v.index===index);
  $("original-info").textContent=s.font+" · "+s.size.toFixed(1)+" pt · Se intenta conservar la fuente; si no está disponible se usa una equivalente.";
  $("original-value").value=prev?.text??s.text;
  $("original-fit").checked=prev?.fit??false;
  $("original-dialog").hidden=false;
  $("original-value").focus();
  $("original-apply").onclick=()=>{
   if(page!==activePage()||file!==sourceFile)return;
   const value=$("original-value").value;
   snapshot();
   page.textEdits=(page.textEdits||[]).filter(v=>v.index!==index);
   if(value!==s.text)page.textEdits.push({index,text:value,fit:$("original-fit").checked});
   $("original-dialog").hidden=true;updateEditStatus();toast("Cambio registrado. Usa Previsualizar para comprobar el resultado.");
  };
 }catch(err){toast(err.message)}
});
$("original-cancel").onclick=()=>{$("original-dialog").hidden=true};
$("original-preview").onclick=async()=>{
 if(!sourceFile)return;
 const win=window.open("about:blank","_blank");
 if(!win){toast("Permite ventanas emergentes para previsualizar.");return}
 try{
  const fd=new FormData();fd.append("file",sourceFile);fd.append("operations",JSON.stringify(pages));
  const res=await fetch("/api/editor/save",{method:"POST",body:fd});
  if(!res.ok){const data=await res.json();throw Error(data.error)}
  const url=URL.createObjectURL(await res.blob());win.location.href=url;
  setTimeout(()=>URL.revokeObjectURL(url),300000);
 }catch(err){win.close();toast(err.message)}
};
