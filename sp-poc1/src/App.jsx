import { useState, useEffect, useRef, useMemo } from "react";
import * as d3 from "d3";
import { groupBy, sumBy, orderBy, meanBy, maxBy } from "lodash-es";

// ─── SEED DATA ──────────────────────────────────────────────
const BRANDS = ["Bimbo","Coca-Cola","Danone","Nestlé","Unilever","PepsiCo"];
const STORES = ["Carrefour Palermo","Coto Belgrano","Jumbo Unicenter","Disco Recoleta","Changomás Morón","Vea Córdoba","Walmart Avellaneda","DIA San Telmo"];
const PRODUCTS = [
  {name:"Pan Lactal Bimbo",brand:"Bimbo",cat:"Bakery",price:1850,cost:1200,shelfLife:7},
  {name:"Coca-Cola 2.25L",brand:"Coca-Cola",cat:"Beverages",price:2100,cost:1350,shelfLife:180},
  {name:"Yogur Danone Frutilla",brand:"Danone",cat:"Dairy",price:950,cost:620,shelfLife:21},
  {name:"Nestlé Chocolate 170g",brand:"Nestlé",cat:"Snacks",price:1600,cost:980,shelfLife:365},
  {name:"Dove Jabón 90g",brand:"Unilever",cat:"Personal Care",price:780,cost:420,shelfLife:730},
  {name:"Lay's Clásicas 270g",brand:"PepsiCo",cat:"Snacks",price:2400,cost:1500,shelfLife:90},
  {name:"Bimbo Tortillas x8",brand:"Bimbo",cat:"Bakery",price:1450,cost:900,shelfLife:14},
  {name:"Sprite 1.5L",brand:"Coca-Cola",cat:"Beverages",price:1750,cost:1100,shelfLife:180},
  {name:"Activia Natural",brand:"Danone",cat:"Dairy",price:1100,cost:700,shelfLife:28},
  {name:"Nescafé Dolca 170g",brand:"Nestlé",cat:"Beverages",price:3200,cost:2000,shelfLife:365},
  {name:"Rexona Aerosol",brand:"Unilever",cat:"Personal Care",price:2800,cost:1600,shelfLife:730},
  {name:"Pepsi 2.25L",brand:"PepsiCo",cat:"Beverages",price:1950,cost:1250,shelfLife:180},
];

const seed = (s) => { let h=s; return()=>{h=Math.imul(h^(h>>>16),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^=h>>>16)>>>0)/4294967296;};};
const rng = seed(42);
const rand = (a,b) => a + rng() * (b-a);

const DAYS = 30;
const genDates = () => Array.from({length:DAYS},(unused,i)=>{const d=new Date(2026,1,16);d.setDate(d.getDate()-DAYS+i+1);return d;});
const dates = genDates();
const fmtDate = d => d.toLocaleDateString("en",{month:"short",day:"numeric"});

const storeProductData = [];
STORES.forEach(store => {
  PRODUCTS.forEach(prod => {
    let stock = Math.round(rand(20,80));
    const baseDemand = rand(5,25);
    dates.forEach((date,di) => {
      const dow = date.getDay();
      const weekendMult = (dow===0||dow===6) ? rand(1.2,1.6) : 1;
      const trend = 1 + Math.sin(di/7)*0.15;
      const promo = rng() > 0.92 ? rand(1.3,1.8) : 1;
      const demand = Math.round(baseDemand * weekendMult * trend * promo * rand(0.7,1.3));
      const sold = Math.min(demand, stock);
      const stockout = demand > stock;
      const lostSales = stockout ? (demand - stock) * prod.price : 0;
      const reorder = stock < baseDemand * 2 ? Math.round(baseDemand * rand(3,5)) : 0;
      const received = rng()>0.6 && reorder>0 ? reorder : 0;
      stock = Math.max(0, stock - sold + received);
      storeProductData.push({store,product:prod.name,brand:prod.brand,cat:prod.cat,price:prod.price,cost:prod.cost,date,dateStr:fmtDate(date),dayIdx:di,demand,sold,stock,stockout,lostSales,reorder,received,promo:promo>1});
    });
  });
});

// ─── KPI CALCULATIONS ──────────────────────────────────────
const totalLostRevenue = Math.round(sumBy(storeProductData, 'lostSales'));
const totalSold = Math.round(sumBy(storeProductData, d => d.sold * d.price));
const stockoutEvents = storeProductData.filter(d=>d.stockout).length;
const totalEvents = storeProductData.length;
const stockoutRate = ((stockoutEvents/totalEvents)*100).toFixed(1);

// ─── THEME & UTILS ─────────────────────────────────────────
const colors = {
  bg:"#0a0e1a", card:"#111827", cardHover:"#1a2340", border:"#1e293b",
  accent:"#38bdf8", accentDim:"#0ea5e9", danger:"#ef4444", dangerDim:"#dc2626",
  success:"#22c55e", warn:"#f59e0b", purple:"#a78bfa",
  text:"#f1f5f9", textDim:"#94a3b8", textMuted:"#64748b"
};

const fmt$ = n => n>=1e6? `$${(n/1e6).toFixed(1)}M` : n>=1e3? `$${(n/1e3).toFixed(1)}K` : `$${n}`;
const fmtN = n => n>=1e6? `${(n/1e6).toFixed(1)}M` : n>=1e3? `${(n/1e3).toFixed(1)}K` : `${n}`;

// ─── SPARKLINE ──────────────────────────────────────────────
function SparkLine({data, width=120, height=32, color=colors.accent, filled=false}) {
  const path = useMemo(()=>{
    if(!data||!data.length) return "";
    const xS=d3.scaleLinear().domain([0,data.length-1]).range([2,width-2]);
    const yS=d3.scaleLinear().domain([d3.min(data)*0.9,d3.max(data)*1.1]).range([height-2,2]);
    const line=d3.line().x((v,i)=>xS(i)).y(d=>yS(d)).curve(d3.curveCatmullRom);
    return line(data);
  },[data,width,height]);
  const area = useMemo(()=>{
    if(!filled||!data||!data.length) return "";
    const xS=d3.scaleLinear().domain([0,data.length-1]).range([2,width-2]);
    const yS=d3.scaleLinear().domain([d3.min(data)*0.9,d3.max(data)*1.1]).range([height-2,2]);
    const a=d3.area().x((v,i)=>xS(i)).y0(height).y1(d=>yS(d)).curve(d3.curveCatmullRom);
    return a(data);
  },[data,filled,width,height]);
  return(
    <svg width={width} height={height} style={{overflow:"visible"}}>
      {filled && <path d={area} fill={color} opacity={0.15}/>}
      <path d={path} fill="none" stroke={color} strokeWidth={1.5}/>
    </svg>
  );
}

// ─── ANOMALY BADGE ──────────────────────────────────────────
function AnomalyBadge({level}) {
  const c = level==="critical"?colors.danger:level==="warning"?colors.warn:colors.success;
  const label = level==="critical"?"CRITICAL":level==="warning"?"WARNING":"NORMAL";
  return <span style={{fontSize:10,fontWeight:700,color:c,background:`${c}18`,padding:"2px 8px",borderRadius:20,letterSpacing:0.5}}>{label}</span>;
}

// ─── KPI CARD ───────────────────────────────────────────────
function KpiCard({label, value, sub, color=colors.accent, icon, spark, trend}) {
  return (
    <div style={{background:colors.card, border:`1px solid ${colors.border}`, borderRadius:16, padding:"20px 22px", display:"flex", flexDirection:"column", gap:6, position:"relative", overflow:"hidden"}}>
      <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${color}00,${color},${color}00)`}}/>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:12,color:colors.textMuted,fontWeight:600,textTransform:"uppercase",letterSpacing:1}}>{label}</span>
        {icon && <span style={{fontSize:18}}>{icon}</span>}
      </div>
      <div style={{display:"flex",alignItems:"flex-end",gap:10}}>
        <span style={{fontSize:28,fontWeight:800,color:colors.text,letterSpacing:-1}}>{value}</span>
        {trend && <span style={{fontSize:12,fontWeight:600,color:trend>0?colors.danger:colors.success,marginBottom:4}}>{trend>0?"▲":"▼"} {Math.abs(trend)}%</span>}
      </div>
      {sub && <span style={{fontSize:11,color:colors.textDim}}>{sub}</span>}
      {spark && <div style={{marginTop:4}}>{spark}</div>}
    </div>
  );
}

// ─── DEMAND CHART ───────────────────────────────────────────
function DemandChart({data, width=600}) {
  const h = 200;
  const grouped = groupBy(data, 'dayIdx');
  const daily = Object.keys(grouped).sort((a,b)=>a-b).map(k => {
    const g = grouped[k];
    return {dayIdx:+k, dateStr:g[0].dateStr, demand:sumBy(g,'demand'), sold:sumBy(g,'sold'), lostSales:sumBy(g,'lostSales'), stockouts:g.filter(x=>x.stockout).length};
  });
  const maxD = d3.max(daily,d=>d.demand)*1.1;
  const xS = d3.scaleLinear().domain([0,daily.length-1]).range([40,width-10]);
  const yS = d3.scaleLinear().domain([0,maxD]).range([h-30,10]);
  const demandLine = d3.line().x((v,i)=>xS(i)).y(d=>yS(d.demand)).curve(d3.curveCatmullRom);
  const soldArea = d3.area().x((v,i)=>xS(i)).y0(h-30).y1(d=>yS(d.sold)).curve(d3.curveCatmullRom);
  const [hover,setHover]=useState(null);
  return(
    <svg width={width} height={h} style={{overflow:"visible"}} onMouseLeave={()=>setHover(null)}>
      <defs><linearGradient id="soldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.accent} stopOpacity={0.3}/><stop offset="100%" stopColor={colors.accent} stopOpacity={0.02}/></linearGradient></defs>
      {[0,0.25,0.5,0.75,1].map(t=><line key={t} x1={40} x2={width-10} y1={yS(maxD*t)} y2={yS(maxD*t)} stroke={colors.border} strokeDasharray="3,3"/>)}
      {[0,0.25,0.5,0.75,1].map(t=><text key={t} x={36} y={yS(maxD*t)+4} textAnchor="end" fill={colors.textMuted} fontSize={9}>{fmtN(Math.round(maxD*t))}</text>)}
      <path d={soldArea(daily)} fill="url(#soldG)"/>
      <path d={demandLine(daily)} fill="none" stroke={colors.accent} strokeWidth={2}/>
      <path d={d3.line().x((v,i)=>xS(i)).y(d=>yS(d.sold)).curve(d3.curveCatmullRom)(daily)} fill="none" stroke={colors.success} strokeWidth={1.5} strokeDasharray="4,3"/>
      {daily.map((d,i)=>d.stockouts>2&&<circle key={i} cx={xS(i)} cy={yS(d.demand)} r={3} fill={colors.danger} opacity={0.7}/>)}
      {daily.map((d,i)=><rect key={i} x={xS(i)-8} y={10} width={16} height={h-40} fill="transparent" onMouseEnter={()=>setHover(i)} style={{cursor:"crosshair"}}/>)}
      {hover!==null&&(
        <g>
          <line x1={xS(hover)} x2={xS(hover)} y1={10} y2={h-30} stroke={colors.accent} strokeDasharray="2,2" opacity={0.5}/>
          <rect x={xS(hover)+10} y={20} width={145} height={68} rx={8} fill={colors.card} stroke={colors.border}/>
          <text x={xS(hover)+20} y={36} fill={colors.text} fontSize={11} fontWeight={700}>{daily[hover].dateStr}</text>
          <text x={xS(hover)+20} y={52} fill={colors.accent} fontSize={10}>Demand: {fmtN(daily[hover].demand)} units</text>
          <text x={xS(hover)+20} y={65} fill={colors.success} fontSize={10}>Sold: {fmtN(daily[hover].sold)} units</text>
          <text x={xS(hover)+20} y={78} fill={colors.danger} fontSize={10}>Lost: {fmt$(daily[hover].lostSales)}</text>
        </g>
      )}
      {daily.filter((v,i)=>i%5===0).map((d,idx)=><text key={idx} x={xS(d.dayIdx)} y={h-14} textAnchor="middle" fill={colors.textMuted} fontSize={9}>{d.dateStr}</text>)}
    </svg>
  );
}

// ─── REPLENISHMENT TABLE ─────────────────────────────────────
function ReplenishmentTable({data}) {
  const today = dates[dates.length-1];
  const todayData = data.filter(d=>d.date.getTime()===today.getTime() && d.stock < 15);
  const sorted = orderBy(todayData, ['lostSales'],['desc']).slice(0,8);
  return(
    <div style={{overflowX:"auto"}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
        <thead><tr style={{borderBottom:`1px solid ${colors.border}`}}>
          {["Product","Store","Stock","Demand","Priority","Action"].map(h=><th key={h} style={{padding:"8px 10px",textAlign:"left",color:colors.textMuted,fontWeight:600,fontSize:10,textTransform:"uppercase",letterSpacing:0.5}}>{h}</th>)}
        </tr></thead>
        <tbody>{sorted.map((r,i)=>{
          const urgency = r.stock===0?"critical":r.stock<5?"warning":"normal";
          const reorderQty = Math.round(r.demand * 3.5);
          return(
            <tr key={i} style={{borderBottom:`1px solid ${colors.border}15`}}>
              <td style={{padding:"10px",color:colors.text,fontWeight:500}}>{r.product}</td>
              <td style={{padding:"10px",color:colors.textDim}}>{r.store.split(" ")[0]}</td>
              <td style={{padding:"10px"}}><span style={{color:urgency==="critical"?colors.danger:urgency==="warning"?colors.warn:colors.text,fontWeight:700}}>{r.stock}</span></td>
              <td style={{padding:"10px",color:colors.textDim}}>{r.demand}/day</td>
              <td style={{padding:"10px"}}><AnomalyBadge level={urgency}/></td>
              <td style={{padding:"10px"}}><span style={{background:`${colors.accent}20`,color:colors.accent,padding:"4px 10px",borderRadius:8,fontWeight:600,fontSize:11}}>Order {reorderQty} units</span></td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

// ─── ANOMALY FEED ──────────────────────────────────────────
function AnomalyFeed({data}) {
  const anomalies = useMemo(()=>{
    const recent = data.filter(d=>d.dayIdx>=DAYS-3);
    const items = [];
    const stockoutGroups = groupBy(recent.filter(d=>d.stockout), d=>`${d.product}|${d.store}`);
    Object.entries(stockoutGroups).forEach(([k,v])=>{
      if(v.length>=2){
        const [prod,store]=k.split("|");
        items.push({level:"critical",msg:`${prod} — consecutive stockouts at ${store.split(" ")[0]}`,impact:fmt$(sumBy(v,'lostSales')),time:`${v.length} days`});
      }
    });
    const demandSpikes = groupBy(recent, 'product');
    Object.entries(demandSpikes).forEach(([prod,rows])=>{
      const avgD = meanBy(rows,'demand');
      const maxRow = maxBy(rows,'demand');
      if(maxRow && maxRow.demand > avgD*1.8){
        items.push({level:"warning",msg:`Unusual demand spike for ${prod}`,impact:`${Math.round((maxRow.demand/avgD-1)*100)}% above avg`,time:"Today"});
      }
    });
    items.push({level:"warning",msg:"Supplier delay detected — Bimbo warehouse",impact:"ETA +2 days",time:"2h ago"});
    items.push({level:"critical",msg:"Dairy cold chain risk — Disco Recoleta",impact:"12 SKUs at risk",time:"45m ago"});
    return items.slice(0,6);
  },[data]);
  return(
    <div style={{display:"flex",flexDirection:"column",gap:8}}>
      {anomalies.map((a,i)=>(
        <div key={i} style={{display:"flex",alignItems:"flex-start",gap:10,padding:"10px 14px",background:`${a.level==="critical"?colors.danger:colors.warn}08`,border:`1px solid ${a.level==="critical"?colors.danger:colors.warn}20`,borderRadius:12}}>
          <span style={{marginTop:2,width:8,height:8,borderRadius:4,background:a.level==="critical"?colors.danger:colors.warn,flexShrink:0}}/>
          <div style={{flex:1}}>
            <div style={{fontSize:12,color:colors.text,fontWeight:500}}>{a.msg}</div>
            <div style={{display:"flex",gap:12,marginTop:4}}>
              <span style={{fontSize:10,color:colors.textMuted}}>Impact: <b style={{color:a.level==="critical"?colors.danger:colors.warn}}>{a.impact}</b></span>
              <span style={{fontSize:10,color:colors.textMuted}}>{a.time}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── BRAND BREAKDOWN ────────────────────────────────────────
function BrandBreakdown({data}) {
  const byBrand = groupBy(data, 'brand');
  const summary = Object.entries(byBrand).map(([brand,rows])=>({brand,lost:sumBy(rows,'lostSales'),sold:sumBy(rows,r=>r.sold*r.price),stockouts:rows.filter(r=>r.stockout).length}));
  const sorted = orderBy(summary,'lost','desc');
  const maxLost = d3.max(sorted,d=>d.lost);
  return(
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {sorted.map((b,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:12}}>
          <span style={{width:80,fontSize:12,color:colors.text,fontWeight:600,textAlign:"right"}}>{b.brand}</span>
          <div style={{flex:1,height:24,background:colors.border+"40",borderRadius:6,overflow:"hidden",position:"relative"}}>
            <div style={{height:"100%",width:`${(b.lost/maxLost)*100}%`,background:`linear-gradient(90deg,${colors.danger}80,${colors.danger})`,borderRadius:6,transition:"width 0.6s"}}/>
            <span style={{position:"absolute",right:8,top:4,fontSize:10,fontWeight:700,color:colors.text}}>{fmt$(b.lost)}</span>
          </div>
          <span style={{fontSize:10,color:colors.textMuted,width:70,textAlign:"right"}}>{b.stockouts} events</span>
        </div>
      ))}
    </div>
  );
}

// ─── STORE HEATMAP ──────────────────────────────────────────
function StoreHeatmap({data}) {
  const byStore = groupBy(data, 'store');
  const summary = Object.entries(byStore).map(([store,rows])=>{
    const total=rows.length; const outs=rows.filter(r=>r.stockout).length;
    return {store:store.split(" ").slice(0,2).join(" "),rate:((outs/total)*100),lost:sumBy(rows,'lostSales')};
  });
  const sorted = orderBy(summary,'rate','desc');
  const maxRate = d3.max(sorted,d=>d.rate);
  return(
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
      {sorted.map((s,i)=>{
        const intensity = s.rate/maxRate;
        return(
          <div key={i} style={{padding:"12px 14px",borderRadius:12,background:`rgba(239,68,68,${intensity*0.15+0.03})`,border:`1px solid rgba(239,68,68,${intensity*0.3})`}}>
            <div style={{fontSize:12,fontWeight:600,color:colors.text}}>{s.store}</div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:6}}>
              <span style={{fontSize:20,fontWeight:800,color:d3.interpolateRgb(colors.warn,colors.danger)(intensity)}}>{s.rate.toFixed(1)}%</span>
              <span style={{fontSize:10,color:colors.textMuted,alignSelf:"flex-end"}}>{fmt$(s.lost)} lost</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── AI INSIGHT PANEL ──────────────────────────────────────
function AIInsightPanel() {
  const insights = [
    {icon:"🧠",title:"Demand Pattern Detected",body:"Weekend bakery demand at Coto Belgrano is 47% higher than weekdays. Current reorder schedule doesn't account for this — shifting Thursday orders up by 1 day would prevent ~68% of weekend stockouts.",tag:"Forecasting"},
    {icon:"🔗",title:"Cross-Category Signal",body:"When Coca-Cola 2.25L goes out of stock, Pepsi 2.25L sales spike 2.3x at the same store. Coordinating replenishment for both reduces combined lost revenue by $42K/month.",tag:"Cannibalization"},
    {icon:"⚡",title:"Supplier Optimization",body:"Bimbo deliveries to Changomás arrive 6.2 hours later than other stores on average. Rerouting through the Morón distribution center could improve fill rate by 12%.",tag:"Supply Chain"},
  ];
  return(
    <div style={{display:"flex",flexDirection:"column",gap:12}}>
      {insights.map((ins,i)=>(
        <div key={i} style={{padding:"16px 18px",borderRadius:14,background:`linear-gradient(135deg,${colors.card},${colors.cardHover})`,border:`1px solid ${colors.border}`,position:"relative",overflow:"hidden"}}>
          <div style={{position:"absolute",top:0,right:0,width:80,height:80,background:`radial-gradient(circle,${colors.purple}10,transparent)`,borderRadius:"0 14px 0 80px"}}/>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
            <span style={{fontSize:18}}>{ins.icon}</span>
            <span style={{fontSize:13,fontWeight:700,color:colors.text}}>{ins.title}</span>
            <span style={{marginLeft:"auto",fontSize:9,fontWeight:700,color:colors.purple,background:`${colors.purple}18`,padding:"2px 8px",borderRadius:20}}>{ins.tag}</span>
          </div>
          <p style={{fontSize:12,lineHeight:1.6,color:colors.textDim,margin:0}}>{ins.body}</p>
        </div>
      ))}
    </div>
  );
}

// ─── RECOVERY GAUGE ─────────────────────────────────────────
function RecoveryGauge() {
  const recoverable = 72;
  const r = 60, cx = 70, cy = 70;
  const startAngle = -Math.PI * 0.75;
  const endAngle = Math.PI * 0.75;
  const totalAngle = endAngle - startAngle;
  const filledAngle = startAngle + (recoverable/100)*totalAngle;
  const bgArc = d3.arc()({innerRadius:r-8,outerRadius:r,startAngle:startAngle+Math.PI/2,endAngle:endAngle+Math.PI/2});
  const fillArc = d3.arc()({innerRadius:r-8,outerRadius:r,startAngle:startAngle+Math.PI/2,endAngle:filledAngle+Math.PI/2});
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
      <svg width={140} height={110}>
        <g transform={`translate(${cx},${cy})`}>
          <path d={bgArc} fill={colors.border}/>
          <path d={fillArc} fill="url(#gaugeGrad)"/>
          <defs><linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={colors.warn}/><stop offset="100%" stopColor={colors.success}/></linearGradient></defs>
        </g>
        <text x={cx} y={cy+5} textAnchor="middle" fill={colors.text} fontSize={26} fontWeight={800}>{recoverable}%</text>
        <text x={cx} y={cy+20} textAnchor="middle" fill={colors.textMuted} fontSize={9}>recoverable</text>
      </svg>
      <div style={{textAlign:"center",marginTop:4}}>
        <div style={{fontSize:11,color:colors.textDim}}>With SimplePilot AI layer</div>
        <div style={{fontSize:18,fontWeight:800,color:colors.success,marginTop:2}}>{fmt$(Math.round(totalLostRevenue*0.72))}</div>
        <div style={{fontSize:10,color:colors.textMuted}}>estimated monthly recovery</div>
      </div>
    </div>
  );
}

// ─── NAV TAB ───────────────────────────────────────────────
function Tab({label,active,onClick,icon}) {
  return(
    <button onClick={onClick} style={{display:"flex",alignItems:"center",gap:6,padding:"8px 16px",borderRadius:10,border:"none",background:active?`${colors.accent}18`:"transparent",color:active?colors.accent:colors.textMuted,fontSize:12,fontWeight:active?700:500,cursor:"pointer",transition:"all 0.2s",letterSpacing:active?0.3:0}}>
      <span style={{fontSize:14}}>{icon}</span>{label}
    </button>
  );
}

// ─── MAIN APP ──────────────────────────────────────────────
export default function App() {
  const [view,setView]=useState("dashboard");
  const [brand,setBrand]=useState("All");
  const [store,setStore]=useState("All");
  const [chartW,setChartW]=useState(600);
  const chartRef=useRef();

  useEffect(()=>{
    const obs=new ResizeObserver(e=>{if(e[0])setChartW(Math.min(e[0].contentRect.width,900));});
    if(chartRef.current)obs.observe(chartRef.current);
    return()=>obs.disconnect();
  },[]);

  const filtered = useMemo(()=>{
    let d = storeProductData;
    if(brand!=="All") d=d.filter(r=>r.brand===brand);
    if(store!=="All") d=d.filter(r=>r.store===store);
    return d;
  },[brand,store]);

  const fLost=Math.round(sumBy(filtered,'lostSales'));
  const fSold=Math.round(sumBy(filtered,r=>r.sold*r.price));
  const fStockouts=filtered.filter(d=>d.stockout).length;
  const fRate=((fStockouts/filtered.length)*100).toFixed(1);
  const dailyLost = dates.map((dt,i)=>sumBy(filtered.filter(r=>r.dayIdx===i),'lostSales'));
  const dailySold = dates.map((dt,i)=>sumBy(filtered.filter(r=>r.dayIdx===i),r=>r.sold*r.price));

  return(
    <div style={{minHeight:"100vh",background:colors.bg,color:colors.text,fontFamily:"'Inter',-apple-system,sans-serif"}}>
      {/* HEADER */}
      <div style={{padding:"16px 24px",borderBottom:`1px solid ${colors.border}`,display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:12}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:32,height:32,borderRadius:8,background:`linear-gradient(135deg,${colors.accent},${colors.purple})`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:900,fontSize:14,color:"#fff"}}>S</div>
          <div>
            <div style={{fontSize:15,fontWeight:800,letterSpacing:-0.5}}>SimplePilot</div>
            <div style={{fontSize:9,color:colors.textMuted,fontWeight:600,textTransform:"uppercase",letterSpacing:1.5}}>Retail Intelligence</div>
          </div>
        </div>
        <div style={{display:"flex",gap:4,background:colors.card,padding:4,borderRadius:12,border:`1px solid ${colors.border}`}}>
          <Tab label="Dashboard" icon="📊" active={view==="dashboard"} onClick={()=>setView("dashboard")}/>
          <Tab label="Replenishment" icon="📦" active={view==="replenishment"} onClick={()=>setView("replenishment")}/>
          <Tab label="AI Insights" icon="🧠" active={view==="insights"} onClick={()=>setView("insights")}/>
          <Tab label="Anomalies" icon="⚡" active={view==="anomalies"} onClick={()=>setView("anomalies")}/>
        </div>
        <div style={{display:"flex",gap:8}}>
          <select value={brand} onChange={e=>setBrand(e.target.value)} style={{background:colors.card,color:colors.text,border:`1px solid ${colors.border}`,borderRadius:8,padding:"6px 10px",fontSize:11,cursor:"pointer"}}>
            <option value="All">All Brands</option>
            {BRANDS.map(b=><option key={b} value={b}>{b}</option>)}
          </select>
          <select value={store} onChange={e=>setStore(e.target.value)} style={{background:colors.card,color:colors.text,border:`1px solid ${colors.border}`,borderRadius:8,padding:"6px 10px",fontSize:11,cursor:"pointer"}}>
            <option value="All">All Stores</option>
            {STORES.map(s=><option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {/* CONTENT */}
      <div style={{padding:"20px 24px",maxWidth:1100,margin:"0 auto"}}>
        {/* KPIs */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:14,marginBottom:20}}>
          <KpiCard label="Lost Revenue" value={fmt$(fLost)} sub="From stockouts in 30 days" color={colors.danger} icon="💸" trend={8.2} spark={<SparkLine data={dailyLost} color={colors.danger} filled/>}/>
          <KpiCard label="Total Sales" value={fmt$(fSold)} sub="Successfully fulfilled" color={colors.success} icon="✅" trend={-2.1} spark={<SparkLine data={dailySold} color={colors.success} filled/>}/>
          <KpiCard label="Stockout Rate" value={`${fRate}%`} sub={`${fStockouts} events detected`} color={colors.warn} icon="⚠️"/>
          <KpiCard label="Fill Rate" value={`${(100-parseFloat(fRate)).toFixed(1)}%`} sub="Order fulfillment" color={colors.accent} icon="📈"/>
        </div>

        {view==="dashboard" && (
          <>
            <div ref={chartRef} style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px",marginBottom:16}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Demand vs. Fulfilled Sales</div>
                  <div style={{fontSize:11,color:colors.textMuted}}>Gap = lost revenue opportunity</div>
                </div>
                <div style={{display:"flex",gap:16}}>
                  <span style={{fontSize:10,display:"flex",alignItems:"center",gap:4}}><span style={{width:12,height:2,background:colors.accent,display:"inline-block"}}/>Demand</span>
                  <span style={{fontSize:10,display:"flex",alignItems:"center",gap:4}}><span style={{width:12,height:2,background:colors.success,display:"inline-block",borderTop:"1px dashed"}}/>Sold</span>
                  <span style={{fontSize:10,display:"flex",alignItems:"center",gap:4}}><span style={{width:6,height:6,borderRadius:3,background:colors.danger,display:"inline-block"}}/>Stockout</span>
                </div>
              </div>
              <DemandChart data={filtered} width={chartW-42}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
              <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
                <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>Lost Revenue by Brand</div>
                <div style={{fontSize:11,color:colors.textMuted,marginBottom:14}}>Which brands are bleeding most</div>
                <BrandBreakdown data={filtered}/>
              </div>
              <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
                <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>Stockout Rate by Store</div>
                <div style={{fontSize:11,color:colors.textMuted,marginBottom:14}}>Heat map of problem locations</div>
                <StoreHeatmap data={filtered}/>
              </div>
            </div>
          </>
        )}

        {view==="replenishment" && (
          <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:16}}>
            <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>AI-Powered Replenishment Orders</div>
                  <div style={{fontSize:11,color:colors.textMuted}}>Priority-ranked by revenue impact</div>
                </div>
                <span style={{fontSize:10,background:`${colors.success}18`,color:colors.success,padding:"4px 12px",borderRadius:20,fontWeight:700}}>AUTO-GENERATED</span>
              </div>
              <ReplenishmentTable data={filtered}/>
            </div>
            <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px",display:"flex",flexDirection:"column",alignItems:"center"}}>
              <div style={{fontSize:14,fontWeight:700,marginBottom:4,alignSelf:"flex-start"}}>Recovery Potential</div>
              <div style={{fontSize:11,color:colors.textMuted,marginBottom:16,alignSelf:"flex-start"}}>What our AI can save you</div>
              <RecoveryGauge/>
            </div>
          </div>
        )}

        {view==="insights" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
            <div>
              <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>AI-Generated Insights</div>
              <div style={{fontSize:11,color:colors.textMuted,marginBottom:14}}>Patterns your team can not see manually</div>
              <AIInsightPanel/>
            </div>
            <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
              <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>Recovery Potential</div>
              <div style={{fontSize:11,color:colors.textMuted,marginBottom:16}}>Estimated impact of AI recommendations</div>
              <RecoveryGauge/>
              <div style={{marginTop:20,padding:16,background:`${colors.accent}08`,borderRadius:12,border:`1px solid ${colors.accent}20`}}>
                <div style={{fontSize:12,fontWeight:700,color:colors.accent,marginBottom:6}}>How it works</div>
                <div style={{fontSize:11,color:colors.textDim,lineHeight:1.7}}>
                  Our ML models analyze demand patterns, seasonality, promotions, weather, and cross-category effects to generate forecasts 3-14 days ahead. Replenishment recommendations are optimized for cost, shelf life, and supplier constraints.
                </div>
              </div>
            </div>
          </div>
        )}

        {view==="anomalies" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
            <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Live Anomaly Detection</div>
                  <div style={{fontSize:11,color:colors.textMuted}}>Real-time alerts requiring attention</div>
                </div>
                <span style={{fontSize:10,background:`${colors.danger}18`,color:colors.danger,padding:"4px 12px",borderRadius:20,fontWeight:700}}>LIVE</span>
              </div>
              <AnomalyFeed data={filtered}/>
            </div>
            <div>
              <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px",marginBottom:16}}>
                <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>Stockout Heatmap</div>
                <div style={{fontSize:11,color:colors.textMuted,marginBottom:14}}>Store-level risk assessment</div>
                <StoreHeatmap data={filtered}/>
              </div>
              <div style={{background:colors.card,border:`1px solid ${colors.border}`,borderRadius:16,padding:"20px"}}>
                <div style={{fontSize:14,fontWeight:700,marginBottom:4}}>Brand Risk Exposure</div>
                <div style={{fontSize:11,color:colors.textMuted,marginBottom:14}}>Revenue at risk by brand</div>
                <BrandBreakdown data={filtered}/>
              </div>
            </div>
          </div>
        )}

        <div style={{marginTop:24,padding:"16px 0",borderTop:`1px solid ${colors.border}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <span style={{fontSize:10,color:colors.textMuted}}>SimplePilot Retail Intelligence • Demo Environment • Simulated Data</span>
          <span style={{fontSize:10,color:colors.textMuted}}>Last sync: {new Date().toLocaleTimeString()}</span>
        </div>
      </div>
    </div>
  );
}


