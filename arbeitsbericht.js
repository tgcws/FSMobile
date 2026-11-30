(function () {
  'use strict';
  const moduleId = 'arbeitsbericht';
  const storage = {current:moduleId+'-current-v1',archive:moduleId+'-archive-v1',pointer:moduleId+'-current-archive-id-v1'};
  const capabilities = {draft:true,archive:true,pdf:true,signatures:true,import:false,export:false};
  function runtime() {
    'use strict';
    const MODULE_ID='arbeitsbericht', TITLE='Arbeitsbericht';
    const KEYS={current:MODULE_ID+'-current-v1',archive:MODULE_ID+'-archive-v1',pointer:MODULE_ID+'-current-archive-id-v1'};
    const clone=v=>JSON.parse(JSON.stringify(v));
    const isObject=v=>v && typeof v==='object' && !Array.isArray(v);
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const uid=()=>crypto.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
    const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.slice(8)+'.'+v.slice(5,7)+'.'+v.slice(0,4):v;
    const checks=['arbeitsnachweise','stundennachweis','materialnachweis','fahrtkosten'];
    const labels={objekt:'Objekt',anschrift:'Anschrift',termin:'Termin',bearbeitetDurch:'Bearbeitet durch',ansprechpartner:'Ansprechpartner/in',telefon:'Telefon',email:'E-Mail',arbeiten:'Ausgeführte Arbeiten',hinfahrt:'Hinfahrt (km)',rueckfahrt:'Rückfahrt (km)',ort:'Ort',datum:'Datum',ausfuehrender:'Name Ausführender',auftraggeber:'Name Auftraggeber oder Beauftragter',arbeitsnachweise:'Arbeitsnachweise',stundennachweis:'Stundennachweis',materialnachweis:'Materialnachweis',fahrtkosten:'Fahrtkosten'};
    const workLabels={datum:'Datum',name:'Name',beginn:'Arbeitsbeginn',ende:'Arbeitsende',pause:'Pause (Min.)',folgetag:'Ende am Folgetag'};
    const materialLabels={artikel:'Artikel Nr.',menge:'Menge',beschreibung:'Beschreibung'};
    const roles=['ausfuehrender','auftraggeber'];
    const confirmation='Der/die Unterzeichner/-in bestätigt die ordnungsgemäße Durchführung der aufgeführten Arbeiten.';
    const workBlank=()=>({id:uid(),datum:'',name:'',beginn:'',ende:'',pause:'',folgetag:false});
    const materialBlank=()=>({id:uid(),artikel:'',menge:'',beschreibung:''});
    const blank=()=>({version:1,fields:Object.fromEntries(Object.keys(labels).map(k=>[k,checks.includes(k)?false:''])),workRows:[workBlank()],materialRows:[materialBlank()],approvals:{ausfuehrender:[],auftraggeber:[]}});
    function normalize(data) {
      if(!isObject(data))throw new Error('data');
      const source=clone(data),fallback=blank();
      if(source.version!==undefined && source.version!==1)throw new Error('version');
      if(source.fields!==undefined && !isObject(source.fields))throw new Error('fields');
      const fields={...source.fields};
      for(const k of Object.keys(labels))fields[k]=checks.includes(k)?fields[k]===true:String(fields[k]??'');
      const next={...source,version:1,fields};
      for(const [key,definition,make] of [['workRows',workLabels,workBlank],['materialRows',materialLabels,materialBlank]]){
        if(source[key]!==undefined && !Array.isArray(source[key]))throw new Error(key);
        const ids=new Set();next[key]=(source[key]?.length?source[key]:[make()]).map(row=>{
          if(!isObject(row))throw new Error('row');const r={...row};
          r.id=typeof r.id==='string' && r.id && !ids.has(r.id)?r.id:uid();ids.add(r.id);
          for(const k of Object.keys(definition))r[k]=k==='folgetag'?r[k]===true:String(r[k]??'');return r;
        });
      }
      if(source.approvals!==undefined && !isObject(source.approvals))throw new Error('approvals');
      next.approvals={...fallback.approvals,...source.approvals};
      for(const role of roles){const strokes=next.approvals[role];if(!Array.isArray(strokes)||strokes.some(s=>!Array.isArray(s)||!s.length||s.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>1))))throw new Error('signature');}
      return next;
    }
    let state=blank(),timer=0,storageBlocked=false,saveFailed=false,busy=false,active=null;
    const notify=message=>window.FSMOBILE_STANDARD.showToast(message);
    function collectData(){finishGesture();return clone(state);}
    function saveFormNow(){clearTimeout(timer);finishGesture();const ok=!storageBlocked && commit({[KEYS.current]:JSON.stringify(state)});if(!ok&&!saveFailed)notify('Eingaben konnten nicht gespeichert werden. Bitte den Arbeitsbericht geöffnet lassen.');saveFailed=!ok;return ok;}
    function applyData(data,options){const next=normalize(data);if((!options||options.persist!==false)&&!commit({[KEYS.current]:JSON.stringify(next)}))return false;active=null;storageBlocked=false;state=next;render();return true;}
    function grow(el){if(el.tagName==='TEXTAREA'){el.style.height='auto';el.style.height=Math.max(el.id==='arbeiten'?120:46,el.scrollHeight)+'px';}}
    function field(key,type='text'){
      const label=labels[key];if(checks.includes(key))return '<label class="choice"><input type="checkbox" data-field="'+key+'" id="'+key+'"><span>'+label+'</span></label>';
      const attrs=' id="'+key+'" data-field="'+key+'"';
      return '<label class="field-group"><span>'+label+'</span>'+(type==='textarea'?'<textarea rows="1"'+attrs+'></textarea>':'<input type="'+type+'"'+attrs+(key==='hinfahrt'||key==='rueckfahrt'?' inputmode="decimal"':'')+'>')+'</label>';
    }
    function render(){
      active=null;
      document.getElementById('metaFields').innerHTML=field('objekt','textarea')+field('termin','date')+field('anschrift','textarea')+field('bearbeitetDurch')+field('ansprechpartner')+field('telefon','tel')+field('email','email');
      document.getElementById('typeFields').innerHTML=checks.slice(0,3).map(k=>field(k)).join('');
      document.getElementById('workDescription').innerHTML=field('arbeiten','textarea');
      document.getElementById('travelFields').innerHTML=field('fahrtkosten')+field('hinfahrt')+field('rueckfahrt');
      document.getElementById('completionFields').innerHTML=field('ort')+field('datum','date');
      document.getElementById('signatures').innerHTML=roles.map(role=>'<div class="signature-block">'+field(role,'textarea')+'<svg id="signature-'+role+'" class="signature-pad" data-signature="'+role+'" viewBox="0 0 1000 300" role="img" aria-label="Unterschrift '+(role==='ausfuehrender'?'Ausführender':'Auftraggeber oder Beauftragter')+'"></svg><button type="button" data-clear-signature="'+role+'" data-fsmobile-action="delete">Unterschrift löschen</button></div>').join('');
      document.querySelectorAll('[data-field]').forEach(el=>{if(el.type==='checkbox')el.checked=state.fields[el.dataset.field];else el.value=state.fields[el.dataset.field];grow(el);});
      renderRows('workRows');renderRows('materialRows');roles.forEach(drawSignature);updateCalculations();
    }
    function renderRows(key){
      const definition=key==='workRows'?workLabels:materialLabels;
      document.getElementById(key).innerHTML=state[key].map((row,i)=>'<tr data-row-id="'+esc(row.id)+'">'+Object.entries(definition).map(([k,label])=>{
        const attr=' data-table="'+key+'" data-row="'+i+'" data-key="'+k+'" aria-label="'+label+' Zeile '+(i+1)+'"';
        if(k==='folgetag')return '<td><label class="choice"><input type="checkbox"'+attr+(row[k]?' checked':'')+'><span>Folgetag</span></label></td>';
        const type=k==='datum'?'date':['beginn','ende'].includes(k)?'time':'text';
        return '<td>'+(['beschreibung','name','artikel'].includes(k)?'<textarea rows="1"'+attr+'>'+esc(row[k])+'</textarea>':'<input type="'+type+'"'+attr+' value="'+esc(row[k])+'"'+(['pause','menge'].includes(k)?' inputmode="decimal"':'')+'>')+'</td>';
      }).join('')+(key==='workRows'?'<td class="hours-cell"><output data-hours="'+i+'"></output></td>':'')+'<td><button type="button" data-remove-table="'+key+'" data-remove-row="'+i+'" data-fsmobile-action="delete" aria-label="Zeile '+(i+1)+' löschen">Löschen</button></td></tr>').join('');
      document.querySelectorAll('#'+key+' textarea').forEach(grow);updateCalculations();
    }
    function timeResult(row){
      if(!row.beginn&&!row.ende&&!row.pause&&!row.folgetag)return {minutes:null,message:'',empty:true};
      const valid=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
      if(!valid(row.beginn)||!valid(row.ende))return {minutes:null,message:'Beginn und Ende vollständig angeben.'};
      if(row.pause && !/^\d+$/.test(row.pause))return {minutes:null,message:'Pause als ganze, nichtnegative Minuten angeben.'};
      const m=v=>Number(v.slice(0,2))*60+Number(v.slice(3));const duration=m(row.ende)-m(row.beginn)+(row.folgetag?1440:0),pause=Number(row.pause||0);
      if(duration<0)return {minutes:null,message:'Ende liegt vor Beginn. Folgetag prüfen.'};
      if(!Number.isSafeInteger(pause)||pause>duration)return {minutes:null,message:'Pause darf die Arbeitsdauer nicht überschreiten.'};
      return {minutes:duration-pause,message:''};
    }
    const hours=minutes=>(minutes/60).toFixed(2).replace('.',',');
    const decimalValid=v=>!v||/^\d+(?:[.,]\d{1,3})?$/.test(v);
    function totals(){const result=state.workRows.map(timeResult);return {minutes:result.reduce((sum,r)=>sum+(r.minutes??0),0),invalid:result.filter(r=>r.message).length,result};}
    function updateCalculations(){
      const total=totals();document.querySelectorAll('[data-hours]').forEach(el=>{const r=total.result[Number(el.dataset.hours)];el.textContent=r.message || (r.minutes===null?'—':hours(r.minutes));el.classList.toggle('validation-message',!!r.message);});
      document.getElementById('totalHours').textContent=(total.invalid?'Teilsumme gültiger Zeilen: ':'Gesamt (Std.): ')+hours(total.minutes)+(total.invalid?' · '+total.invalid+' unvollständige/ungültige Zeile(n)':'');
      document.querySelectorAll('[data-key="pause"],[data-key="beginn"],[data-key="ende"]').forEach(el=>el.setAttribute('aria-invalid',String(!!total.result[Number(el.dataset.row)]?.message)));
      document.querySelectorAll('[data-key="menge"],#hinfahrt,#rueckfahrt').forEach(el=>{const ok=decimalValid(el.value);el.setCustomValidity(ok?'':'Bitte eine nichtnegative Zahl mit höchstens drei Nachkommastellen eingeben.');el.setAttribute('aria-invalid',String(!ok));});
    }
    function input(event){const el=event.target;if(el.dataset.field)state.fields[el.dataset.field]=el.type==='checkbox'?el.checked:el.value;else if(el.dataset.table)state[el.dataset.table][Number(el.dataset.row)][el.dataset.key]=el.type==='checkbox'?el.checked:el.value;else return;grow(el);updateCalculations();saveFormNow();}
    function drawSignature(role){const svg=document.getElementById('signature-'+role);const strokes=[...state.approvals[role],...(active?.role===role?[active.points]:[])];svg.innerHTML=strokes.map(s=>s.length===1?'<circle cx="'+s[0][0]*1000+'" cy="'+s[0][1]*300+'" r="2.5"/>':'<polyline points="'+s.map(p=>p[0]*1000+','+p[1]*300).join(' ')+'" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>').join('');}
    function point(event,svg){const r=svg.getBoundingClientRect();return [Math.max(0,Math.min(1,(event.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(event.clientY-r.top)/r.height))];}
    function finishGesture(){if(!active)return;const a=active;active=null;state.approvals[a.role].push(a.points);drawSignature(a.role);}
    document.addEventListener('pointerdown',e=>{const svg=e.target.closest('[data-signature]');if(!svg||active||e.button!==0)return;e.preventDefault();active={role:svg.dataset.signature,id:e.pointerId,points:[point(e,svg)]};svg.setPointerCapture(e.pointerId);drawSignature(active.role);});
    document.addEventListener('pointermove',e=>{if(!active||active.id!==e.pointerId)return;e.preventDefault();const svg=document.getElementById('signature-'+active.role);active.points.push(point(e,svg));drawSignature(active.role);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{if(active?.id===e.pointerId){finishGesture();saveFormNow();}});
    function commit(writes) {
      const before = {};
      try {
        Object.keys(writes).forEach(k => { before[k] = localStorage.getItem(k); });
        Object.entries(writes).forEach(([k, v]) => {
          if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
          if (localStorage.getItem(k) !== v) throw new Error('write-verification');
        });
        return true;
      } catch (error) {
        let rollbackFailed = false;
        Object.entries(before).forEach(([k, v]) => {
          try {
            if (localStorage.getItem(k) === v) return;
            if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
            if (localStorage.getItem(k) !== v) rollbackFailed = true;
          } catch (_) { rollbackFailed = true; }
        });
        if (rollbackFailed) notify('Speichern fehlgeschlagen. Der vorherige Speicherstand konnte nicht vollständig wiederhergestellt werden. Eingaben bitte geöffnet lassen.');
        return false;
      }
    }
    function archiveEntries() {
      const raw = localStorage.getItem(KEYS.archive);
      const data = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(data) || data.some(e => !isObject(e) || !e.id || !isObject(e.data))) throw new Error('invalid-archive');
      return data;
    }
    const archiveTitle = data => data.fields.objekt || 'Ohne Objekt';
    function saveArchive() {
      if (!saveFormNow()) return false;
      try {
        const entries = archiveEntries(), pointer = localStorage.getItem(KEYS.pointer);
        const index = entries.findIndex(e => e.id === pointer), previous = entries[index];
        const standard = window.FSMOBILE_STANDARD.createArchiveEntry({ moduleId: MODULE_ID, title: archiveTitle(state), meta: { object: state.fields.objekt, date: state.fields.datum, type: 'Arbeitsbericht', anlage: state.fields.bearbeitetDurch }, data: collectData(), previous });
        const entry = { ...previous, ...standard, meta: { ...previous?.meta, ...standard.meta } };
        if (index >= 0) entries[index] = entry; else entries.unshift(entry);
        if (!commit({ [KEYS.archive]: JSON.stringify(entries), [KEYS.pointer]: entry.id })) throw new Error('save-archive');
        renderArchive(); notify(index >= 0 ? 'Formular aktualisiert.' : 'Formular im Archiv gespeichert.'); return entry;
      } catch (_) { notify('Formular konnte nicht im Archiv gespeichert werden.'); return false; }
    }
    function archiveDate(value, time = false) {
      if (!value) return time ? 'nicht verfügbar' : 'Datum fehlt';
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return String(value);
      return time ? date.toLocaleString('de-DE') : date.toLocaleDateString('de-DE');
    }
    function renderArchive() {
      const entries = archiveEntries().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      const pointer = localStorage.getItem(KEYS.pointer);
      const list = document.getElementById('archiveList');
      list.innerHTML = entries.length ? entries.map(e => {
        const current = e.id === pointer;
        return '<article class="archive-item archive-item-detailed' + (current ? ' archive-item-current' : '') + '" data-archive-id="' + esc(e.id) + '"' + (current ? ' aria-current="true"' : '') + '>' +
          '<div class="archive-detail-host"><div class="archive-detail"><div class="archive-detail-head"><span class="archive-type-badge">Arbeitsbericht</span><span class="archive-entry-date">' + esc(archiveDate(e.data?.fields?.datum)) + '</span></div>' +
          '<div class="archive-detail-object">Objekt: ' + esc(e.meta?.object || e.data?.fields?.objekt || 'nicht vorhanden') + '</div>' +
          '<div class="archive-detail-grid"><span class="archive-detail-pair"><b>Termin: </b><span>' + esc(e.data?.fields?.termin || 'nicht vorhanden') + '</span></span><span class="archive-detail-pair"><b>Name: </b><span>' + esc(e.data?.fields?.bearbeitetDurch || e.meta?.anlage || 'nicht vorhanden') + '</span></span></div>' +
          '<div class="archive-detail-updated">Zuletzt geändert: ' + esc(archiveDate(e.updatedAt || e.createdAt, true)) + (current ? ' · Aktuell geöffnet' : '') + '</div></div></div>' +
          '<button type="button" class="archive-open-list-btn" data-archive-open="' + esc(e.id) + '">Öffnen</button>' +
          '<button type="button" class="archive-delete-list-btn danger" data-archive-delete="' + esc(e.id) + '" data-fsmobile-action="delete">Löschen</button></article>';
      }).join('') : '<p class="archive-empty">Noch keine Archiv-Einträge vorhanden.</p>';
      applyArchiveFilter(entries);
    }
    function applyArchiveFilter(entries = archiveEntries()) {
      const query = document.getElementById('archiveFilter').value.trim().toLocaleLowerCase('de-DE');
      const list = document.getElementById('archiveList');
      let visible = 0;
      list.querySelectorAll('.archive-item').forEach(item => {
        const entry = entries.find(e => e.id === item.dataset.archiveId);
        const searchable = item.textContent + ' ' + JSON.stringify([entry?.title, entry?.meta, entry?.data]);
        const matches = !query || searchable.toLocaleLowerCase('de-DE').includes(query);
        item.hidden = !matches;
        item.classList.toggle('archive-item-filtered-out', !matches);
        if (matches) visible++;
      });
      let empty = list.querySelector('.archive-filter-empty');
      if (!empty) {
        empty = document.createElement('p'); empty.className = 'archive-empty archive-filter-empty';
        empty.textContent = 'Keine Archiv-Einträge zum Filter gefunden.'; list.appendChild(empty);
      }
      empty.hidden = !(query && entries.length && visible === 0);
      document.getElementById('archiveFilterCount').textContent = visible + ' / ' + entries.length;
    }
    function openArchive() {
      try { renderArchive(); document.getElementById('archiveOverlay').hidden = false; document.getElementById('archiveFilter').focus(); notify('Archiv wurde geöffnet.'); }
      catch (_) { notify('Archiv konnte nicht geöffnet werden. Gespeicherte Daten bleiben unverändert.'); }
    }
    function closeArchive() { document.getElementById('archiveOverlay').hidden = true; }
    async function replaceConfirmation(message) {
      const ui = window.parent.FSMOBILE_UI;
      return ui ? ui.confirm(message, 'Entwurf ersetzen?', 'Ersetzen') : window.confirm(message);
    }
    async function openEntry(id) {
      try {
        const entry = archiveEntries().find(e => e.id === id); if (!entry) return;
        if (JSON.stringify(state) !== JSON.stringify(normalize(entry.data)) && !await replaceConfirmation('Den aktuellen Entwurf durch diesen Archiveintrag ersetzen? Noch nicht archivierte Änderungen werden dabei ersetzt.')) return;
        clearTimeout(timer);
        const next = normalize(entry.data);
        if (!commit({ [KEYS.current]: JSON.stringify(next), [KEYS.pointer]: id })) throw new Error('open-archive');
        state = next; storageBlocked = false; render(); closeArchive(); notify('Archiv-Eintrag wurde geöffnet.');
      } catch (_) { notify('Archiv-Eintrag konnte nicht geöffnet werden.'); }
    }
    function deleteEntry(id) {
      if (!window.confirm('Archiv-Eintrag wirklich löschen?')) return;
      try {
        const writes = { [KEYS.archive]: JSON.stringify(archiveEntries().filter(e => e.id !== id)) };
        if (localStorage.getItem(KEYS.pointer) === id) writes[KEYS.pointer] = null;
        if (!commit(writes)) throw new Error('delete-archive');
        renderArchive(); notify('Archiv-Eintrag wurde gelöscht.');
      } catch (_) { notify('Archiv-Eintrag konnte nicht gelöscht werden.'); }
    }
    function clearForm() {
      if (!window.confirm('Formular wirklich leeren?')) return false;
      clearTimeout(timer);
      const next = blank();
      if (!commit({ [KEYS.current]: JSON.stringify(next), [KEYS.pointer]: null })) { notify('Formular konnte nicht geleert werden.'); return false; }
      storageBlocked = false; state = next; render(); notify('Formular geleert.'); return true;
    }
    async function exportPdf(){
      if(busy)return false;finishGesture();updateCalculations();
      const invalid=document.querySelector('#reportForm :invalid');
      if(invalid){invalid.reportValidity();notify('Bitte die markierten Eingaben prüfen.');return false;}
      busy=true;
      try{
        const data=collectData(),doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
        const left=14,width=182,bottom=277,line=4;let y=0;
        const font=(bold=false,size=9)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(0,0,0);};
        const lines=(value,w,size=9)=>{font(false,size);return doc.splitTextToSize(String(value??'').trim()||'-',w);};
        function header(){font(true,14);doc.setFillColor(255,180,71);doc.rect(10,24,190,10,'F');doc.text(TITLE,left,31);y=41;}
        function next(){doc.addPage();header();}
        function ensure(h){if(y+h>bottom)next();}
        function heading(text,min=20){ensure(min);font(true,10);doc.setFillColor(255,180,71);doc.rect(left,y,width,7,'F');doc.text(text,left+2,y+5);y+=10;}
        function fieldPdf(label,value){
          const content=lines(value,width-4);let offset=0;
          do{ensure(15);font(true,9);doc.text(label+(offset?' (Fortsetzung)':''),left,y+4);y+=8;const take=Math.max(1,Math.min(content.length-offset,Math.floor((bottom-y)/line)));font();doc.text(content.slice(offset,offset+take),left+2,y);offset+=take;y+=take*line+3;if(offset<content.length)next();}while(offset<content.length);
        }
        function table(headers,widths,rows){
          const headLines=headers.map((h,i)=>lines(h,widths[i]-4,8));const hh=Math.max(...headLines.map(l=>l.length))*line+4;
          function tableHead(){ensure(hh+8);font(true,8);doc.setFillColor(255,180,71);doc.rect(left,y,width,hh,'F');let x=left;headLines.forEach((ls,i)=>{doc.text(ls,x+2,y+4);x+=widths[i];});y+=hh;}
          tableHead();
          for(const row of rows){const cells=row.map((v,i)=>lines(v,widths[i]-4,8)),count=Math.max(...cells.map(l=>l.length));let offset=0;
            while(offset<count){if(bottom-y<8){next();tableHead();}const take=Math.max(1,Math.min(count-offset,Math.floor((bottom-y-4)/line))),h=take*line+4;let x=left;font(false,8);doc.setDrawColor(200);doc.setLineWidth(.2);
              cells.forEach((ls,i)=>{doc.rect(x,y,widths[i],h);const part=ls.slice(offset,offset+take);if(part.length)doc.text(part,x+2,y+4);x+=widths[i];});y+=h;offset+=take;if(offset<count){next();tableHead();}
            }
          }y+=5;
        }
        header();
        checks.slice(0,3).forEach((k,i)=>{const x=left+i*61;doc.setDrawColor(0);doc.rect(x,y,3,3);if(data.fields[k]){doc.line(x,y,x+3,y+3);doc.line(x+3,y,x,y+3);}font(false,9);doc.text(labels[k],x+5,y+2.8);});y+=10;
        // Two-column metadata retains long values with the same safe pagination as tables.
        table(['Objekt / Anschrift','Termin / Bearbeitung'],[100,82],[[data.fields.objekt+'\n'+data.fields.anschrift,date(data.fields.termin)+'\nBearbeitet durch: '+(data.fields.bearbeitetDurch||'-')]]);
        fieldPdf('Ansprechpartner/in',data.fields.ansprechpartner);
        table(['Telefon','E-Mail'],[70,112],[[data.fields.telefon,data.fields.email]]);
        heading('Ausgeführte Arbeiten');fieldPdf('Beschreibung',data.fields.arbeiten);
        heading('Arbeitsnachweis',30);
        const results=data.workRows.map(timeResult),invalidCount=results.filter(r=>r.message).length;
        table(['Datum','Name','Arbeitsbeginn','Arbeitsende','Pause (Min.)','Ende am Folgetag','Arbeitsstunden'],[22,41,23,23,17,24,32],data.workRows.map((r,i)=>[date(r.datum),r.name,r.beginn,r.ende,r.pause||'0',r.folgetag?'Ja':'Nein',results[i].message|| (results[i].minutes===null?'-':hours(results[i].minutes))]));
        fieldPdf(invalidCount?'Teilsumme gültiger Zeilen (Std.)':'Gesamt (Std.)',hours(results.reduce((sum,r)=>sum+(r.minutes??0),0))+(invalidCount?' · '+invalidCount+' unvollständige/ungültige Zeile(n)':''));
        heading('Fahrtkosten');fieldPdf('Fahrtkosten ausgewählt',data.fields.fahrtkosten?'Ja':'Nein');table(['Hinfahrt (km)','Rückfahrt (km)'],[91,91],[[data.fields.hinfahrt,data.fields.rueckfahrt]]);
        heading('Materialnachweis',28);table(['Artikel Nr.','Menge','Beschreibung'],[35,22,125],data.materialRows.map(r=>[r.artikel,r.menge,r.beschreibung]));
        heading('Bestätigung',55);fieldPdf('Bestätigung der Arbeiten',confirmation);
        table(['Ort','Datum'],[120,62],[[data.fields.ort,date(data.fields.datum)]]);
        for(const role of roles){
          const label=labels[role],nameLines=lines(data.fields[role],width-4);
          ensure(Math.min(65+nameLines.length*line,bottom-41));fieldPdf(label,data.fields[role]);ensure(40);
          const x=left,w=85,h=25;
          doc.setDrawColor(28,28,30);doc.setFillColor(28,28,30);doc.setLineWidth(.35);doc.setLineCap('round');doc.setLineJoin('round');
          for(const stroke of data.approvals[role]){if(stroke.length===1)doc.circle(x+stroke[0][0]*w,y+stroke[0][1]*h,.3,'F');else for(let i=1;i<stroke.length;i++)doc.line(x+stroke[i-1][0]*w,y+stroke[i-1][1]*h,x+stroke[i][0]*w,y+stroke[i][1]*h);}
          y+=h+2;doc.setDrawColor(150);doc.line(x,y,x+w,y);font(false,8);doc.text(role==='ausfuehrender'?'Unterschrift Ausführender':'Unterschrift Auftraggeber oder Beauftragter',x,y+5);y+=12;
        }
        for(let p=1;p<=doc.getNumberOfPages();p++){doc.setPage(p);doc.setDrawColor(209,209,214);doc.line(left,284,196,284);font(false,7.5);doc.text('FSMobile · Arbeitsbericht',left,289);doc.text('Seite '+p+' / '+doc.getNumberOfPages(),196,289,{align:'right'});}
        window.FSMOBILE_STAMP_PDF_LOGO(doc);
        doc.save(window.FSMOBILE_STANDARD.pdfFileName([data.fields.objekt||'Arbeitsbericht',data.fields.datum||data.fields.termin||today()]));
        notify('PDF-Export wurde erstellt.');return true;
      }catch(error){notify('PDF-Export konnte nicht erstellt werden.');console.error('Arbeitsbericht PDF',error);return false;}finally{busy=false;}
    }
    const form=document.getElementById('reportForm');form.addEventListener('input',input);form.addEventListener('change',input);form.addEventListener('submit',e=>e.preventDefault());
    form.addEventListener('click',e=>{
      const add=e.target.closest('[data-add-table]'),remove=e.target.closest('[data-remove-table]'),clear=e.target.closest('[data-clear-signature]');
      if(add){const key=add.dataset.addTable;state[key].push(key==='workRows'?workBlank():materialBlank());renderRows(key);saveFormNow();document.querySelector('#'+key+' tr:last-child input,#'+key+' tr:last-child textarea')?.focus();}
      if(remove){const key=remove.dataset.removeTable,i=Number(remove.dataset.removeRow);if(!window.confirm('Diese Zeile wirklich löschen?'))return;state[key].splice(i,1);if(!state[key].length)state[key].push(key==='workRows'?workBlank():materialBlank());renderRows(key);saveFormNow();}
      if(clear){if(!window.confirm('Diese Unterschrift wirklich löschen?'))return;active=null;state.approvals[clear.dataset.clearSignature]=[];drawSignature(clear.dataset.clearSignature);saveFormNow();}
    });
    document.getElementById('archiveList').addEventListener('click',e=>{const open=e.target.closest('[data-archive-open]'),del=e.target.closest('[data-archive-delete]');if(open)openEntry(open.dataset.archiveOpen);if(del)deleteEntry(del.dataset.archiveDelete);});
    document.getElementById('archiveFilter').addEventListener('input',()=>{try{applyArchiveFilter();}catch(_){notify('Archiv konnte nicht gelesen werden.');}});
    document.getElementById('archiveCloseButton').addEventListener('click',closeArchive);
    const actions={save:saveArchive,archive:openArchive,clear:clearForm,pdf:exportPdf};
    Object.entries(actions).forEach(([key,action])=>document.querySelector('[data-global-action="'+key+'"]').addEventListener('click',action));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)saveFormNow();});window.addEventListener('pagehide',saveFormNow);
    try{const raw=localStorage.getItem(KEYS.current);if(raw)state=normalize(JSON.parse(raw));}catch(_){storageBlocked=true;notify('Entwurf konnte nicht gelesen werden. Gespeicherte Daten bleiben erhalten; bitte vor dem Leeren ein Backup erstellen.');}
    render();
    window.FSMOBILE_MODULE_API=window.FSMOBILE_STANDARD.createModuleApi({moduleId:MODULE_ID,storage:KEYS,capabilities:{draft:true,archive:true,pdf:true,signatures:true,import:false,export:false},state:{collect:collectData,apply:applyData},lifecycle:{flush:saveFormNow},actions:Object.fromEntries(Object.entries(actions).map(([key,invoke])=>[key,{invoke,isDisabled:()=>busy}]))});
  }
  const css=`
    *{box-sizing:border-box}html{background:transparent;-webkit-text-size-adjust:100%}body{margin:0;background:transparent;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}.container{max-width:1180px;margin:auto;padding:18px}h1{font-size:34px;font-weight:850;margin:0 0 20px}h2{font-size:22px;margin:0 0 16px}.section-heading{border-left:4px solid #ff9500;padding-left:12px}.form-section{padding:16px;margin-bottom:16px;border:1px solid #d8dee7;border-radius:22px;background:#ffffff55}button,input,textarea{font:inherit}button{min-height:46px;min-width:44px;border:0;border-radius:999px;padding:10px 18px;background:#007aff;color:#fff;font-weight:750;cursor:pointer}button:disabled{opacity:.5}.archive-save{background:#ff9500}[data-fsmobile-action=add]{background:#34c759}[data-fsmobile-action=delete]{background:#ff3b30}.clear-btn,.archive-close-btn{background:#8e8e93}.global-actions{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px}.fsmobile-parent-actions-active .global-actions{display:none}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}.field-group{display:flex;flex-direction:column;gap:6px;min-width:0}.field-group>span{font-size:14px;font-weight:650}input:not([type=checkbox]),textarea{width:100%;min-width:0;min-height:46px;padding:10px 12px;border:1px solid #bdc5d0;border-radius:10px;font-size:16px;background:#fff;color:#1c1c1e}textarea{resize:none;overflow:hidden;line-height:1.4}#arbeiten{min-height:120px}.choice-list{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}.choice{display:flex;align-items:center;gap:10px;min-height:46px;min-width:44px;padding:10px;border:1px solid #cbd0d8;border-radius:10px;cursor:pointer}.choice input{width:20px;height:20px;flex:none;accent-color:#e28a00}.table-scroll{overflow-x:auto;margin-bottom:14px}table{border-collapse:collapse;table-layout:fixed;width:100%}.work-table{min-width:1240px}.material-table{min-width:620px}th,td{padding:7px;text-align:left;vertical-align:top;border-bottom:1px solid #d8dee7}th{font-size:13px;background:#ffb44733}th:last-child,td:last-child{width:105px}.hours-cell{font-size:14px;overflow-wrap:anywhere}#totalHours{display:block;font-weight:750;margin:12px 0 20px}.validation-message{color:#b02020;font-weight:650}[aria-invalid=true]{border-color:#c42626!important}input:focus,textarea:focus,button:focus-visible{outline:3px solid #007aff44;outline-offset:2px}.signature-pad{display:block;width:100%;aspect-ratio:10/3;background:white;border:1px solid #aeb8c5;border-radius:10px;touch-action:none;user-select:none;-webkit-user-select:none;color:#1c1c1e;margin:12px 0}.signature-pad *{pointer-events:none}.signature-block{min-width:0}.confirmation{line-height:1.5;margin-bottom:20px}.archive-overlay[hidden]{display:none}.archive-overlay{position:fixed;inset:0;z-index:30;background:#1c1c1e66;padding:16px;display:flex;align-items:center;justify-content:center}.archive-dialog{width:min(860px,100%);max-height:90vh;display:flex;flex-direction:column;background:#f8fafc;border-radius:22px;overflow:hidden}.archive-header{padding:16px;display:flex;justify-content:space-between;gap:12px;align-items:center}.archive-header h2{margin:0}.archive-filter-tools{padding:0 16px 14px;display:flex;align-items:center;gap:12px}.archive-list{padding:16px;overflow:auto}.archive-item{padding:14px;border:1px solid #cbd0d8;border-radius:16px;margin-bottom:10px}.archive-item button{margin:10px 8px 0 0}.archive-item-current{border-color:#007aff}.archive-item-filtered-out{display:none!important}.archive-detail-object{overflow-wrap:anywhere}.archive-empty{padding:16px;color:#505964}#archiveFilterCount{white-space:nowrap}@media(max-width:600px){.container{padding:10px}.form-grid{grid-template-columns:1fr}.archive-header{flex-wrap:wrap}}
  `;
  const html=`<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Arbeitsbericht</title><script defer src="vendor/jspdf.umd.min.js"></script><style>${css}</style></head><body><main class="container"><h1>Arbeitsbericht</h1><div class="global-actions"><button type="button" class="archive-save" data-global-action="save">Im Archiv speichern</button><button type="button" class="archive-btn" data-global-action="archive">Archiv</button><button type="button" class="clear-btn" data-global-action="clear">Leeren</button><button type="button" class="pdf-btn" data-global-action="pdf">PDF</button></div><form id="reportForm"><section class="form-section"><h2 class="section-heading">Zuordnung</h2><div id="typeFields" class="choice-list"></div><div id="metaFields" class="form-grid"></div></section><section class="form-section" id="workDescription"></section><section class="form-section"><h2 class="section-heading">Arbeitsnachweis</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Arbeitszeiten, horizontal scrollbar"><table class="work-table"><thead><tr><th>Datum</th><th>Name</th><th>Arbeitsbeginn</th><th>Arbeitsende</th><th>Pause (Min.)</th><th>Ende am Folgetag</th><th>Arbeitsstunden</th><th>Aktion</th></tr></thead><tbody id="workRows"></tbody></table></div><output id="totalHours" aria-live="polite"></output><button type="button" data-add-table="workRows" data-fsmobile-action="add">Arbeitszeit hinzufügen</button></section><section class="form-section"><h2 class="section-heading">Fahrtkosten</h2><div id="travelFields" class="form-grid"></div></section><section class="form-section"><h2 class="section-heading">Materialnachweis</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Materialpositionen, horizontal scrollbar"><table class="material-table"><colgroup><col style="width:23%"><col style="width:15%"><col><col style="width:105px"></colgroup><thead><tr><th>Artikel Nr.</th><th>Menge</th><th>Beschreibung</th><th>Aktion</th></tr></thead><tbody id="materialRows"></tbody></table></div><button type="button" data-add-table="materialRows" data-fsmobile-action="add">Material hinzufügen</button></section><section class="form-section"><h2 class="section-heading">Bestätigung</h2><p class="confirmation">Der/die Unterzeichner/-in bestätigt die ordnungsgemäße Durchführung der aufgeführten Arbeiten.</p><div id="completionFields" class="form-grid"></div><div id="signatures" class="form-grid"></div></section></form></main><div id="archiveOverlay" class="archive-overlay" hidden><div class="archive-dialog" role="dialog" aria-modal="true" aria-labelledby="archiveTitle"><div class="archive-header"><h2 id="archiveTitle">Archiv – Arbeitsbericht</h2><button type="button" id="archiveCloseButton" class="archive-close-btn">Schließen</button></div><div class="archive-filter-tools"><input id="archiveFilter" class="archive-filter-input" type="search" aria-label="Archiv filtern" placeholder="Objekt, Termin, Bearbeitung, Datum …"><span id="archiveFilterCount"></span></div><div id="archiveList" class="archive-list"></div></div></div><script>(${runtime.toString()})();</script></body></html>`;
  window.FSMOBILE_MODULES=window.FSMOBILE_MODULES||{};
  window.FSMOBILE_MODULES[moduleId]={title:'Arbeitsbericht',group:'Kalkulation',description:'Arbeiten, Arbeitszeiten, Fahrtkilometer und Material mit Unterschriften dokumentieren, archivieren und als PDF ausgeben.',html,apiContract:{version:1,storage,capabilities}};
}());
