import {useEffect,useMemo,useRef,useState} from 'react'
import type {PointerEvent as ReactPointerEvent} from 'react'
import type {Player,Tactic} from '../types'

type Mark={id:string;kind:'pass'|'run'|'line';x1:number;y1:number;x2:number;y2:number}
type BoardState={positions:{playerId:string;x:number;y:number}[];marks:Mark[]}
type Props={players:Player[];tactics:Tactic[];onSave:(t:Tactic)=>void;onDelete:(id:string)=>void;onActivity:(s:string)=>void;readOnly?:boolean}
const formations:Record<string,{x:number;y:number}[]>={
 '۲-۲':[{x:50,y:84},{x:27,y:62},{x:73,y:62},{x:50,y:30}],
 '۳-۱':[{x:50,y:84},{x:18,y:55},{x:50,y:62},{x:82,y:55},{x:50,y:27}],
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
    </section>
    {!readOnly&&<div className="tactic-save-row"><button className="btn primary full" onClick={save}>ذخیره سناریو</button>{current&&<button className="btn danger-outline" onClick={()=>{if(confirm('این سناریو حذف شود؟')){onDelete(current.id);fresh()}}}>حذف</button>}</div>}
   </aside>
   <section className="tactics-canvas-panel"><div className="canvas-toolbar"><div><b>زمین فوتسال</b><small>برای جابه‌جایی بازیکنان، آن‌ها را بکشید.</small></div><div className="canvas-actions"><button className="icon-btn" title="چرخش جهت حمله" onClick={()=>setOrientation(o=>o==='attack-up'?'attack-down':'attack-up')}>↕</button>{!readOnly&&<><button className="icon-btn" title="بازگشت آخرین مسیر" onClick={()=>setMarks(old=>old.slice(0,-1))}>↶</button><button className="icon-btn" title="پاک کردن مسیرها" onClick={()=>setMarks([])}>⌫</button><button className="icon-btn" title="پاک کردن چیدمان" onClick={()=>setPositions([])}>♟</button></>}</div></div>
    <div className="pitch-wrap"><svg ref={svgRef} className={`futsal-pitch ${tool!=='select'?'tool-'+tool:''}`} viewBox="0 0 600 900" preserveAspectRatio="none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
     <defs><linearGradient id="turf" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#1d503b"/><stop offset="1" stopColor="#143d2e"/></linearGradient><pattern id="stripes" width="120" height="900" patternUnits="userSpaceOnUse"><rect width="60" height="900" fill="#ffffff" opacity=".025"/></pattern><marker id="passArrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#f2d27e" strokeWidth="1.3"/></marker><marker id="runArrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#7ed9b2" strokeWidth="1.3"/></marker></defs><g transform={orientation==='attack-down'?'rotate(180 300 450)':undefined}>
     <rect width="600" height="900" fill="url(#turf)"/><rect width="600" height="900" fill="url(#stripes)"/><rect x="14" y="14" width="572" height="872" rx="3" fill="none" stroke="#e5e8ce" strokeWidth="3"/><line x1="14" y1="450" x2="586" y2="450" stroke="#e5e8ce" strokeWidth="3"/><circle cx="300" cy="450" r="82" fill="none" stroke="#e5e8ce" strokeWidth="3"/><circle cx="300" cy="450" r="5" fill="#e5e8ce"/><rect x="165" y="14" width="270" height="145" fill="none" stroke="#e5e8ce" strokeWidth="3"/><rect x="225" y="14" width="150" height="62" fill="none" stroke="#e5e8ce" strokeWidth="3"/><rect x="165" y="741" width="270" height="145" fill="none" stroke="#e5e8ce" strokeWidth="3"/><rect x="225" y="824" width="150" height="62" fill="none" stroke="#e5e8ce" strokeWidth="3"/><path d="M14 190 Q90 190 90 270 M586 190 Q510 190 510 270 M14 710 Q90 710 90 630 M586 710 Q510 710 510 630" fill="none" stroke="#e5e8ce" strokeWidth="3"/>
     {marks.map(m=><g key={m.id} pointerEvents="none"><line x1={m.x1*6} y1={m.y1*9} x2={m.x2*6} y2={m.y2*9} stroke={m.kind==='pass'?'#f2d27e':m.kind==='run'?'#7ed9b2':'#ffffff'} strokeWidth={m.kind==='line'?2.5:4} strokeDasharray={m.kind==='run'?'10 9':m.kind==='line'?'5 7':'none'} markerEnd={m.kind==='line'?undefined:m.kind==='pass'?'url(#passArrow)':'url(#runArrow)'} strokeLinecap="round"/></g>)}
     {drawing&&<line x1={drawing.x*6} y1={drawing.y*9} x2={drawing.x*6} y2={drawing.y*9} stroke="#fff" strokeWidth="3"/>}
     {positions.map((pos,i)=>{const p=players.find(x=>x.id===pos.playerId);return <g key={pos.playerId} transform={`translate(${pos.x*6} ${pos.y*9})`} onPointerDown={e=>{if(tool==='select'){e.stopPropagation();setDragging(pos.playerId);(e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId)}}} style={{cursor:tool==='select'?'grab':'pointer'}}><circle r="24" fill="#0c1712" opacity=".45" cy="3"/><circle r="21" fill="#e2bd69" stroke="#fff0c0" strokeWidth="3"/><circle r="16" fill="#c39b48" opacity=".45"/><text y="5" textAnchor="middle" fill="#17130b" fontWeight="800" fontSize="17">{p?.jersey??i+1}</text><text y="39" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="600" stroke="#10291e" strokeWidth="3" paintOrder="stroke">{p?.name?.split(' ')[0]??'بازیکن'}</text></g>})}
     </g><text x="300" y="32" textAnchor="middle" fill="#ffffff" opacity=".38" fontSize="13">{orientation==='attack-up'?'VERJA ATTACK ↑':'VERJA ATTACK ↓'}</text>
    </svg></div>
    <div className="pitch-legend"><span><i className="legend-pass"/> مسیر پاس</span><span><i className="legend-run"/> مسیر حرکت</span><span><i className="legend-player"/> بازیکن</span><span className="muted-text">{positions.length} بازیکن روی زمین</span></div>
   </section>
  </div>
 </div>
}
