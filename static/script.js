const TOOLS = {
  "merge": {
    title: "Unir PDF",
    endpoint: "/api/merge",
    multiple: true,
    accept: ".pdf",
    fields: [],
  },
  "split": {
    title: "Dividir PDF",
    endpoint: "/api/split",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "mode", label: "Modo", type: "select", options: [
          { value: "all", label: "Una página por archivo (ZIP)" },
          { value: "ranges", label: "Extraer rango de páginas" },
        ]},
      { name: "ranges", label: "Rango (ej: 1-3,5)", type: "text", placeholder: "1-3,5" },
    ],
  },
  "compress": {
    title: "Comprimir PDF",
    endpoint: "/api/compress",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "level", label: "Nivel de compresión", type: "select", options: [
          { value: "low", label: "Baja (mejor calidad)" },
          { value: "medium", label: "Media (recomendado)" },
          { value: "high", label: "Alta (menor tamaño)" },
        ]},
    ],
  },
  "rotate": {
    title: "Rotar PDF",
    endpoint: "/api/rotate",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "angle", label: "Ángulo", type: "select", options: [
          { value: "90", label: "90°" },
          { value: "180", label: "180°" },
          { value: "270", label: "270°" },
        ]},
    ],
  },
  "pdf-to-jpg": {
    title: "PDF a JPG",
    endpoint: "/api/pdf-to-jpg",
    multiple: false,
    accept: ".pdf",
    fields: [],
  },
  "jpg-to-pdf": {
    title: "JPG/PNG a PDF",
    endpoint: "/api/jpg-to-pdf",
    multiple: true,
    accept: ".jpg,.jpeg,.png",
    fields: [],
  },
  "pdf-to-word": {
    title: "PDF a Word",
    endpoint: "/api/pdf-to-word",
    multiple: false,
    accept: ".pdf",
    fields: [],
  },
  "word-to-pdf": {
    title: "Word a PDF",
    endpoint: "/api/word-to-pdf",
    multiple: false,
    accept: ".docx",
    fields: [],
  },
  "extract": {
    title: "Extraer páginas",
    endpoint: "/api/extract",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "ranges", label: "Páginas a conservar (ej: 1-3,5)", type: "text", placeholder: "1-3,5" },
    ],
  },
  "remove-pages": {
    title: "Eliminar páginas",
    endpoint: "/api/remove-pages",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "ranges", label: "Páginas a eliminar (ej: 2,4-5)", type: "text", placeholder: "2,4-5" },
    ],
  },
  "watermark": {
    title: "Marca de agua",
    endpoint: "/api/watermark",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "text", label: "Texto de la marca de agua", type: "text", placeholder: "CONFIDENCIAL" },
    ],
  },
  "page-numbers": {
    title: "Numerar páginas",
    endpoint: "/api/page-numbers",
    multiple: false,
    accept: ".pdf",
    fields: [],
  },
  "protect": {
    title: "Proteger PDF",
    endpoint: "/api/protect",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "password", label: "Contraseña", type: "password", placeholder: "••••••••" },
    ],
  },
  "unlock": {
    title: "Desbloquear PDF",
    endpoint: "/api/unlock",
    multiple: false,
    accept: ".pdf",
    fields: [
      { name: "password", label: "Contraseña actual", type: "password", placeholder: "••••••••" },
    ],
  },
  "repair": {
    title: "Reparar PDF",
    endpoint: "/api/repair",
    multiple: false,
    accept: ".pdf",
    fields: [],
  },
};

const overlay = document.getElementById("modal-overlay");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const modalStatus = document.getElementById("modal-status");
const closeBtn = document.getElementById("modal-close");

let selectedFiles = [];
let processing = false;
let activeRequest = null;
let previousFocus = null;
const categories = {
  organizar:["merge","split","rotate","extract","remove-pages","page-numbers"],
  convertir:["pdf-to-jpg","jpg-to-pdf","pdf-to-word","word-to-pdf"],
  editar:["compress","watermark","repair"],
  seguridad:["protect","unlock"]
};
const searchInput = document.getElementById("tool-search");
const toolCards = [...document.querySelectorAll(".card")];
let selectedCategory = "all";
function filterTools(){
  const query=(searchInput?.value||"").trim().toLocaleLowerCase("es");
  let count=0;
  toolCards.forEach(card=>{
    const categoryOk=selectedCategory==="all"||(categories[selectedCategory]||[]).includes(card.dataset.tool);
    const text=(card.textContent||"").toLocaleLowerCase("es");
    const visible=categoryOk&&text.includes(query);
    card.hidden=!visible;if(visible)count++;
  });
  document.getElementById("empty-tools").hidden=count>0;
  document.getElementById("tool-count").textContent=count+" herramientas";
}
searchInput?.addEventListener("input",filterTools);
document.querySelectorAll("[data-filter]").forEach(btn=>btn.addEventListener("click",()=>{
  selectedCategory=btn.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach(b=>{const on=b===btn;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on))});
  filterTools();
}));
filterTools();
const formatSize=bytes=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(2)+" MB";
const isAccepted=(f,tool)=>{
  const ext="."+f.name.split(".").pop().toLowerCase();
  return tool.accept.split(",").includes(ext);
};

document.querySelectorAll(".card").forEach(card => {
  card.setAttribute("tabindex", "0");
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", card.querySelector("h3")?.textContent || "Abrir herramienta");
  card.addEventListener("click", () => openTool(card.dataset.tool));
  card.addEventListener("keydown", e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openTool(card.dataset.tool)}});
});

closeBtn.addEventListener("click", closeModal);
overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!overlay.classList.contains("hidden"))closeModal()});

function closeModal() {
  if(processing){setStatus("La operación está en curso. Espera a que termine antes de cerrar.", "");return;}
  overlay.classList.add("hidden");
  document.body.style.overflow="";
  selectedFiles = [];
  modalStatus.textContent = "";
  modalStatus.className = "";
  document.getElementById("modal-progress").hidden=true;
  previousFocus?.focus();
}

function openTool(toolKey) {
  const tool = TOOLS[toolKey];
  if (!tool) return;
  selectedFiles = [];
  previousFocus=document.activeElement;
  modalTitle.textContent = tool.title;
  document.getElementById("modal-lead").textContent=document.querySelector('[data-tool="'+toolKey+'"] p')?.textContent||"Selecciona tus archivos y configura las opciones.";
  modalStatus.textContent = "";
  modalStatus.className = "";

  let html = `
    <div class="dropzone" id="dropzone">
      <p><strong>↥ Arrastra tu${tool.multiple ? "s archivos" : " archivo"} aquí</strong><br>o haz clic para seleccionarlo${tool.multiple ? "s" : ""}</p><small>Formatos admitidos: ${tool.accept.replaceAll(",",", ")} · Máximo 100 MB por solicitud</small>
      <input type="file" id="file-input" accept="${tool.accept}" ${tool.multiple ? "multiple" : ""}>
      <div class="file-list" id="file-list"></div>
    </div>
  `;

  tool.fields.forEach(field => {
    html += `<div class="field"><label>${field.label}</label>`;
    if (field.type === "select") {
      html += `<select name="${field.name}" id="f-${field.name}">`;
      field.options.forEach(opt => {
        html += `<option value="${opt.value}">${opt.label}</option>`;
      });
      html += `</select>`;
    } else {
      html += `<input type="${field.type}" name="${field.name}" id="f-${field.name}" placeholder="${field.placeholder || ''}">`;
    }
    html += `</div>`;
  });

  html += `<button class="btn-primary" id="submit-btn">Procesar</button>`;

  modalBody.innerHTML = html;
  overlay.classList.remove("hidden");
  document.body.style.overflow="hidden";
  document.getElementById("modal-progress").hidden=true;
  closeBtn.focus();

  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("file-input");
  const fileListEl = document.getElementById("file-list");

  dropzone.setAttribute("role","button");
  dropzone.setAttribute("tabindex","0");
  dropzone.setAttribute("aria-label","Seleccionar archivos");
  dropzone.addEventListener("click", e => {if(e.target!==fileInput)fileInput.click()});
  dropzone.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fileInput.click()}});
  dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    handleFiles(e.dataTransfer.files, tool, fileListEl);
  });
  fileInput.addEventListener("change", () => handleFiles(fileInput.files, tool, fileListEl));

  document.getElementById("submit-btn").addEventListener("click", () => submitTool(toolKey));
}

function handleFiles(fileList, tool, fileListEl) {
  const files=Array.from(fileList);
  const invalid=files.filter(f=>!isAccepted(f,tool));
  if(invalid.length){setStatus("Formato no compatible: "+invalid.map(f=>f.name).join(", "),"error");return}
  const next=tool.multiple?files:files.slice(0,1);
  if(next.reduce((n,f)=>n+f.size,0)>100*1024*1024){setStatus("La selección supera los 100 MB permitidos por solicitud.","error");return}
  selectedFiles=next;
  fileListEl.replaceChildren();
  selectedFiles.forEach((file,index)=>{
    const item=document.createElement("div");item.className="file-item";
    const name=document.createElement("span");name.textContent=(index+1)+". "+file.name;
    const size=document.createElement("small");size.textContent=formatSize(file.size);
    item.append(name,size);fileListEl.append(item);
  });
  setStatus(selectedFiles.length+" archivo(s) listo(s) para procesar.","");
}

async function submitTool(toolKey) {
  const tool=TOOLS[toolKey];
  if(processing)return;
  if(selectedFiles.length===0){setStatus("Selecciona al menos un archivo para continuar.","error");return}
  if(toolKey==="merge"&&selectedFiles.length<2){setStatus("Para unir archivos necesitas al menos dos PDF.","error");return}
  for(const field of tool.fields){const value=document.getElementById("f-"+field.name)?.value.trim();
    if(field.name==="password"&&!value){setStatus("Escribe la contraseña para continuar.","error");return}
    if(field.name==="text"&&!value){setStatus("Escribe el texto de la marca de agua.","error");return}
    if(field.name==="ranges"&&!value&&(toolKey==="extract"||toolKey==="remove-pages"||(toolKey==="split"&&document.getElementById("f-mode")?.value==="ranges"))){setStatus("Indica las páginas o rangos (por ejemplo 1-3,5).","error");return}
  }
  const formData=new FormData();
  if(tool.multiple)selectedFiles.forEach(f=>formData.append("files",f));else formData.append("file",selectedFiles[0]);
  tool.fields.forEach(field=>{const el=document.getElementById("f-"+field.name);if(el)formData.append(field.name,el.value)});
  const button=document.getElementById("submit-btn"),track=document.getElementById("modal-progress"),bar=document.getElementById("modal-progress-bar");
  processing=true;button.disabled=true;button.textContent="Procesando…";closeBtn.disabled=true;track.hidden=false;bar.style.width="0%";
  setStatus("Preparando y subiendo archivos…","");
  try{
    const result=await new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();activeRequest=xhr;xhr.open("POST",tool.endpoint);xhr.responseType="blob";xhr.timeout=300000;
      xhr.upload.onprogress=e=>{if(e.lengthComputable){bar.style.width=Math.round(e.loaded/e.total*85)+"%";setStatus("Subiendo archivos: "+Math.round(e.loaded/e.total*100)+"%","")}};
      xhr.upload.onload=()=>{bar.style.width="90%";setStatus("Procesando el documento en el servidor…","")};
      xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300)resolve({blob:xhr.response,disposition:xhr.getResponseHeader("Content-Disposition")||""});else{xhr.response.text().then(t=>{let message="No se pudo procesar el archivo (HTTP "+xhr.status+").";try{message=JSON.parse(t).error||message}catch(_){}reject(Error(message))}).catch(()=>reject(Error("No se pudo procesar el archivo.")))}};
      xhr.onerror=()=>reject(Error("No hay conexión con el servidor."));
      xhr.ontimeout=()=>reject(Error("El procesamiento superó el tiempo de espera."));
      xhr.send(formData);
    });
    const matched=result.disposition.match(/filename\*?=(?:UTF-8''|["']?)([^;"']+)/i);
    const fileName=matched?decodeURIComponent(matched[1].trim()):"resultado.pdf";
    const url=URL.createObjectURL(result.blob),link=document.createElement("a");
    link.href=url;link.download=fileName;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    bar.style.width="100%";
    setStatus("¡Listo! Se descargó "+fileName+".","success");
  }catch(error){setStatus(error.message||"Ocurrió un error inesperado.","error")}
  finally{processing=false;activeRequest=null;button.disabled=false;button.textContent="Procesar archivo";closeBtn.disabled=false}
}

function setStatus(msg, type) {
  modalStatus.textContent = msg;
  modalStatus.className = type || "";
}
