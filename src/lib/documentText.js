import mammoth from 'mammoth/mammoth.browser.js';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
export async function extractText(file){
 const ext=file.name.toLowerCase().split('.').pop();
 if(ext==='txt'||ext==='md') return await file.text();
 if(ext==='docx'){const r=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});return r.value;}
 if(ext==='xls'||ext==='xlsx'){const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});return wb.SheetNames.map(n=>`SHEET: ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join('\n\n');}
 if(ext==='pptx'){const zip=await JSZip.loadAsync(await file.arrayBuffer());const names=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>Number(a.match(/slide(\d+)/)[1])-Number(b.match(/slide(\d+)/)[1]));const slides=[];for(const n of names){const xml=await zip.files[n].async('string');const words=[...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));if(words.length)slides.push(`SLIDE ${slides.length+1}\n${words.join(' ')}`);}return slides.join('\n\n');}
 if(ext==='pdf'){const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;const data=new Uint8Array(await file.arrayBuffer());const pdf=await pdfjs.getDocument({data}).promise;let text='';for(let p=1;p<=pdf.numPages;p++){const page=await pdf.getPage(p);const content=await page.getTextContent();text+=`\nPAGE ${p}\n${content.items.map(i=>i.str).join(' ')}\n`;}return text;}
 throw new Error('Unsupported file type. Use PDF, DOCX, XLS, XLSX, PPTX, TXT or MD.');
}
