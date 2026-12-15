{x:50,y:84},{x:18,y:55},{x:50,y:62},{x:82,y:55},{x:50,y:27}],
 '۱-۲-۱':[{x:50,y:84},{x:50,y:64},{x:25,y:45},{x:75,y:45},{x:50,y:23}],
 '۴-۰':[{x:18,y:59},{x:39,y:48},{x:61,y:48},{x:82,y:59},{x:50,y:84}]
}
const uid=()=>crypto.randomUUID()
export default function TacticsStudio({players,tactics,onSave,onDelete,onActivity,readOnly=false}:Props){
 const [selected,setSelected]=useState(tactics[0]?.id??'');
 const [name,setName]=useState(tactics[0]?.name??'سناریوی جدید');
 const [formation,setFormation]=useState(tactics[0]?.formation??'۲-۲');
 const [description,setDescription]=useState(tactics[0]?.description??'');
 const [positions,setPositions]=useState<BoardState['positions']>(tactics[0]?.positions??[]);
 const [marks,setMarks]=useState<Mark[]>(tactics[0]?.marks??[]);
 const [tool,setTool]=useState<'select'|'player'|'pass'|'run'|'line'|'erase'>('select');
 const [selectedIds,setSelectedIds]=useState<string[]>(()=>{const ids=(tactics[0]?.positions??[]).map(p=>p.playerId);return ids.length?ids.slice(0,5):players.slice(0,5).map(p=>p.id)});
 const [activePlayer,setActivePlayer]=useState(players[0]?.id??'');
 const [drawing,setDrawing]=useState<{x:number;y:number}|null>(null);
 const [dragging,setDragging]=useState<string|null>(null);
 const [orientation,setOrientation]=useState<'attack-up'|'attack-down'>('attack-up');
 const svgRef=useRef<SVGSVGElement>(null);
 const current=useMemo(()=>tactics.find(t=>t.id===selected),[tactics,selected]);
 useEffect(()=>{if(!selected&&tactics[0])load(tactics[0])},[tactics]);
 function load(t:Tactic){setSelected(t.id);setName(t.name);setFormation(t.formation);setDescription(t.description);setPositions(t.positions??[]);setMarks(t.marks??[]);setSelectedIds((t.positions??[]).map(p=>p.playerId).slice(0,5))}
 function point(e:ReactPointerEvent<SVGSVGElement>){const r=svgRef.current!.getBoundingClientRect();const rawX=(e.clientX-r.left)/r.width*100,rawY=(e.clientY-r.top)/r.height*100;return {x:Math.max(4,Math.min(96,orientation==='attack-down'?100-rawX:rawX)),y:Math.max(3,Math.min(97,orientation==='attack-down'?100-rawY:rawY))}}
 function down(e:ReactPointerEvent<SVGSVGElement>){if(readOnly)return;const p=point(e);if(tool==='player'){if(!activePlayer)return;setPositions(old=>old.some(x=>x.playerId===activePlayer)?old.map(x=>x.playerId===activePlayer?{...x,...p}:x):[...old,{playerId:activePlayer,...p}]);setTool('select');return}if(tool==='pass'||tool==='run'||tool==='line'){setDrawing(p);(e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);return}if(tool==='erase'){const hit=positions.find(x=>Math.hypot(x.x-p.x,x.y-p.y)<5);if(hit)setPositions(old=>old.filter(x=>x.playerId!==hit.playerId));else setMarks(old=>old.filter(m=>Math.min(Math.hypot(m.x1-p.x,m.y1-p.y),Math.hypot(m.x2-p.x,m.y2-p.y))>5));}}
 function move(e:ReactPointerEvent<SVGSVGElement>){if(readOnly||!dragging||tool!=='select')return;const p=point(e);setPositions(old=>old.map(x=>x.playerId===dragging?{...x,...p}:x))}
 function up(e:ReactPointerEvent<SVGSVGElement>){if(drawing){const p=point(e);if(Math.hypot(p.x-drawing.x,p.y-drawing.y)>2)setMarks(old=>[...old,{id:uid(),kind:tool as Mark['kind'],x1:drawing.x,y1:drawing.y,x2:p.x,y2:p.y}]);setDrawing(null)}setDragging(null)}
 function applyFormation(f:string){if(selectedIds.length!==5){alert('برای ورود به زمین دقیقاً پنج بازیکن انتخاب کنید.');return}setFormation(f);const coords=formations[f]??formations['۲-۲'];const chosen=players.filter(p=>selectedIds.includes(p.id)&&p.status!=='غیرفعال').slice(0,5);setPositions(coords.slice(0,chosen.length).map((c,i)=>({playerId:chosen[i].id,...c})));}
 function save(){if(!name.trim()){alert('نام سناریو را وارد کنید.');return}const t:Tactic={id:selected||uid(),name:name.trim(),formation,description,positions,marks};onSave(t);setSelected(t.id);onActivity(`ذخیره سناریوی تاکتیکی «${t.name}»`)}
 function fresh(){setSelected('');setName('سناریوی جدید');setFormation('۲-۲');setDescription('');setPositions([]);setMarks([]);setSelectedIds(players.slice(0,5).map(p=>p.id));setTool('player')}
 const tools:[typeof tool,string,string][]=[['select','انتخاب و جابه‌جایی','↖'],['player','قرار دادن بازیکن','♟'],['pass','مسیر پاس','➜'],['run','مسیر حرکت','⌁'],['line','خط راهنما','／'],['erase','پاک‌کن','⌫']];
 return <div className="tactics-studio">
  <div className="tactics-intro"><div><span className="eyebrow">VERJA PERFORMANCE LAB · TACTICAL ENGINE</span><h2>استودیوی طراحی تاکتیک</h2><p>چیدمان، مسیر حرکت و الگوهای بازی را روی زمین واقعی فوتسال طراحی و ذخیره کن.</p></div><div className="tactic-live"><i/> محیط طراحی محلی <b>{positions.length} بازیکن</b></div></div>
  <div className="tactics-workspace">
   <aside className="tactics-controls">
    <section className="tactic-control-card"><div className="tactic-card-title"><b>سناریوهای ذخیره‌شده</b>{!readOnly&&<button className="btn tiny" onClick={fresh}>＋ جدید</button>}</div>
     <div className="scenario-list">{tactics.map(t=><button key={t.id} className={`scenario-item ${selected===t.id?'chosen':''}`} onClick={()=>load(t)}><span className="scenario-icon">✦</span><span><b>{t.name}</b><small>آرایش {t.formation} · {(t.positions??[]).length} بازیکن</small></span><i>›</i></button>)}{!tactics.length&&<p className="muted-text">هنوز سناریویی ذخیره نشده است.</p>}</div>
    </section>
    <section className="tactic-control-card"><b className="tactic-section-label">مشخصات سناریو</b><label className="field">نام تاکتیک<input disabled={readOnly} value={name} onChange={e=>setName(e.target.value)} placeholder="مثلاً پرس از جلو"/></label><label className="field">توضیحات<textarea disabled={readOnly} value={description} onChange={e=>setDescription(e.target.value)} placeholder="هدف و نکات اجرای تاکتیک..."/></label>
     <label className="field">آرایش پایه<select disabled={readOnly} value={formation} onChange={e=>applyFormation(e.target.value)}>{Object.keys(formations).map(f=><option key={f}>{f}</option>)}</select></label>
     <div className="formation-presets">{Object.keys(formations).map(f=><button key={f} disabled={readOnly} className={formation===f?'active':''} onClick={()=>applyFormation(f)}><strong>{f}</strong><small>آرایش</small></button>)}</div><div className="tactic-roster"><div className="tactic-roster-head"><b>انتخاب ترکیب پنج‌نفره</b><small>{selectedIds.length} از ۵ نفر</small></div><div className="tactic-roster-list">{players.map(p=><label key={p.id} className="tactic-roster-item"><input type="checkbox" disabled={readOnly||(!selectedIds.includes(p.id)&&selectedIds.length>=5)} checked={selectedIds.includes(p.id)} onChange={e=>{const next=e.target.checked?[...selectedIds,p.id]:selectedIds.filter(id=>id!==p.id);setSelectedIds(next);if(activePlayer&&!next.includes(activePlayer))setActivePlayer(next[0]||'')}}/><span><b className={p.captainRank?'captain-name':''}>{p.name}</b><small>{p.nickname} · {p.ageGroup}</small></span>{p.captainRank&&<em>کاپیتان</em>}</label>)}</div><button className="btn tiny full" disabled={readOnly||selectedIds.length!==5} onClick={()=>applyFormation(formation)}>قرار دادن پنج بازیکن در زمین</button></div>
    </section>
    <section className="tactic-control-card"><b className="tactic-section-label">ابزارهای طراحی</b><div className="tactic-tools">{tools.map(([id,label,symbol])=><button key={id} disabled={readOnly} className={tool===id?'active':''} onClick={()=>setTool(id)}><b>{symbol}</b><span>{label}</span></button>)}</div>
     {!readOnly&&<label className="field">بازیکن برای قرارگیری<select value={activePlayer} onChange={e=>setActivePlayer(e.target.value)}>{players.filter(p=>selectedIds.includes(p.id)).map(p=><option value={p.id} key={p.id}>#{p.jersey} · {p.name}</option>)}</select></label>}
     <div className="tactic-help">{tool==='player'?'انتخاب ابزار بازیکن، سپس لمس محل موردنظر روی زمین.':tool==='pass'?'از نقطه شروع تا مقصد بکش تا مسیر پاس ثبت شود.':tool==='run'?'مسیر حرکت بازیکن را با کشیدن روی زمین مشخص کن.':tool==='erase'?'روی بازیکن یا نزدیک خطوط بزن تا حذف شود.':'بازیکنان را مستقیم روی زمین بکش و جابه‌جا کن.'}</div>
