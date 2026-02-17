import { useState, useEffect, useRef, useMemo } from "react";
import * as d3 from "d3";
import { groupBy, sumBy, orderBy, meanBy, maxBy } from "lodash-es";
import logo from "./assets/SimpleCodeLogo.png";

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

const HIST_DAYS = 24;
const FORECAST_DAYS = 10;
const TOTAL_DAYS = HIST_DAYS + FORECAST_DAYS;
const TODAY_IDX = HIST_DAYS - 1;

const genDates = () => Array.from({length:TOTAL_DAYS},(unused,i)=>{
  const d=new Date(2026,1,17); // today
  d.setDate(d.getDate() - HIST_DAYS + 1 + i);
  return d;
});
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
      const isFuture = di > TODAY_IDX;
      const sold = isFuture ? 0 : Math.min(demand, stock);
      const stockout = isFuture ? false : demand > stock;
      const lostSales = stockout ? (demand - stock) * prod.price : 0;
      const reorder = stock < baseDemand * 2 ? Math.round(baseDemand * rand(3,5)) : 0;
      const received = rng()>0.6 && reorder>0 ? reorder : 0;
      if (!isFuture) stock = Math.max(0, stock - sold + received);
      storeProductData.push({store,product:prod.name,brand:prod.brand,cat:prod.cat,price:prod.price,cost:prod.cost,date,dateStr:fmtDate(date),dayIdx:di,demand,sold,stock:isFuture?null:stock,stockout,lostSales,reorder,received,promo:promo>1,isFuture});
    });
  });
});

// ─── KPI CALCULATIONS ──────────────────────────────────────
const histData = storeProductData.filter(d => !d.isFuture);
const totalLostRevenue = Math.round(sumBy(histData, 'lostSales'));

// ─── THEME ──────────────────────────────────────────────────
const C = {
  bg: "#0c1929",
  bgGradient: "linear-gradient(135deg, #0c1929 0%, #0f2744 50%, #0c1929 100%)",
  card: "rgba(14, 36, 64, 0.7)",
  cardBorder: "rgba(56, 189, 248, 0.1)",
  cardHover: "rgba(20, 50, 85, 0.8)",
  border: "rgba(56, 189, 248, 0.08)",
  accent: "#38bdf8",
  accentBright: "#7dd3fc",
  accentDim: "#0ea5e9",
  accentGlow: "rgba(56, 189, 248, 0.15)",
  danger: "#f87171",
  dangerGlow: "rgba(248, 113, 113, 0.12)",
  success: "#4ade80",
  successGlow: "rgba(74, 222, 128, 0.12)",
  warn: "#fbbf24",
  warnGlow: "rgba(251, 191, 36, 0.12)",
  purple: "#a78bfa",
  forecast: "#c084fc",
  forecastGlow: "rgba(192, 132, 252, 0.15)",
  text: "#f0f9ff",
  textDim: "#94a3b8",
  textMuted: "#64748b",
};

const fmt$ = n => n>=1e6? `$${(n/1e6).toFixed(1)}M` : n>=1e3? `$${(n/1e3).toFixed(1)}K` : `$${n}`;
const fmtN = n => n>=1e6? `${(n/1e6).toFixed(1)}M` : n>=1e3? `${(n/1e3).toFixed(1)}K` : `${n}`;

// ─── GLOBAL STYLES ──────────────────────────────────────────
const GLOBAL_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; }
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(56,189,248,0.2); border-radius: 3px; }
  @keyframes float1 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(30px,20px)} }
  @keyframes float2 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(-20px,30px)} }
  @keyframes float3 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(15px,-25px)} }
  @keyframes glow-breathe { 0%,100%{opacity:0.15;transform:scale(0.95)} 50%{opacity:0.3;transform:scale(1.05)} }
  @keyframes fade-in { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
  @keyframes pulse-dot { 0%,100%{box-shadow:0 0 4px rgba(56,189,248,0.4)} 50%{box-shadow:0 0 12px rgba(56,189,248,0.8)} }
  .animate-fade-in { animation: fade-in 0.4s ease-out both; }
  .card-glass {
    background: ${C.card};
    border: 1px solid ${C.cardBorder};
    border-radius: 16px;
    backdrop-filter: blur(12px);
    transition: border-color 0.3s, box-shadow 0.3s;
  }
  .card-glass:hover {
    border-color: rgba(56,189,248,0.2);
    box-shadow: 0 0 30px rgba(56,189,248,0.05);
  }
`;

function InjectStyles() {
  useEffect(() => {
    const id = "sp-global-css";
    if (!document.getElementById(id)) {
      const style = document.createElement("style");
      style.id = id;
      style.textContent = GLOBAL_CSS;
      document.head.appendChild(style);
    }
  }, []);
  return null;
}

// ─── ANIMATED BACKGROUND ────────────────────────────────────
function AnimatedBg() {
  return (
    <div style={{position:"fixed",inset:0,zIndex:0,pointerEvents:"none",overflow:"hidden"}}>
      <div style={{position:"absolute",top:"-10%",left:"-5%",width:500,height:500,borderRadius:"50%",background:"radial-gradient(circle,rgba(56,189,248,0.08),transparent 70%)",animation:"float1 20s ease-in-out infinite"}}/>
      <div style={{position:"absolute",bottom:"-10%",right:"-5%",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,rgba(14,165,233,0.06),transparent 70%)",animation:"float2 25s ease-in-out infinite"}}/>
      <div style={{position:"absolute",top:"40%",right:"20%",width:300,height:300,borderRadius:"50%",background:"radial-gradient(circle,rgba(167,139,250,0.04),transparent 70%)",animation:"float3 18s ease-in-out infinite"}}/>
      <div style={{position:"absolute",inset:0,backgroundImage:"linear-gradient(rgba(56,189,248,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.02) 1px, transparent 1px)",backgroundSize:"60px 60px"}}/>
    </div>
  );
}

// ─── SPARKLINE ──────────────────────────────────────────────
function SparkLine({data, width=120, height=32, color=C.accent, filled=false}) {
  const path = useMemo(()=>{
    if(!data||!data.length) return "";
    const xS=d3.scaleLinear().domain([0,data.length-1]).range([2,width-2]);
    const yS=d3.scaleLinear().domain([d3.min(data)*0.9,d3.max(data)*1.1]).range([height-2,2]);
    return d3.line().x((v,i)=>xS(i)).y(d=>yS(d)).curve(d3.curveCatmullRom)(data);
  },[data,width,height]);
  const area = useMemo(()=>{
    if(!filled||!data||!data.length) return "";
    const xS=d3.scaleLinear().domain([0,data.length-1]).range([2,width-2]);
    const yS=d3.scaleLinear().domain([d3.min(data)*0.9,d3.max(data)*1.1]).range([height-2,2]);
    return d3.area().x((v,i)=>xS(i)).y0(height).y1(d=>yS(d)).curve(d3.curveCatmullRom)(data);
  },[data,filled,width,height]);
  return(
    <svg width={width} height={height} style={{overflow:"visible"}}>
      {filled && <path d={area} fill={color} opacity={0.12}/>}
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} style={{filter:`drop-shadow(0 0 4px ${color}40)`}}/>
    </svg>
  );
}

// ─── ANOMALY BADGE ──────────────────────────────────────────
function AnomalyBadge({level}) {
  const config = {critical:{c:C.danger,l:"CRITICAL"},warning:{c:C.warn,l:"WARNING"},normal:{c:C.success,l:"NORMAL"}}[level];
  return <span style={{fontSize:10,fontWeight:700,color:config.c,background:`${config.c}15`,padding:"3px 10px",borderRadius:20,letterSpacing:0.5,border:`1px solid ${config.c}25`}}>{config.l}</span>;
}

// ─── KPI CARD ───────────────────────────────────────────────
function KpiCard({label, value, sub, color=C.accent, icon, spark, trend, delay=0}) {
  return (
    <div className="card-glass animate-fade-in" style={{padding:"22px 24px",display:"flex",flexDirection:"column",gap:8,position:"relative",overflow:"hidden",animationDelay:`${delay}ms`}}>
      <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,transparent,${color},transparent)`}}/>
      <div style={{position:"absolute",top:-20,right:-20,width:80,height:80,borderRadius:"50%",background:`radial-gradient(circle,${color}12,transparent)`,pointerEvents:"none"}}/>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:11,color:C.textMuted,fontWeight:600,textTransform:"uppercase",letterSpacing:1.2}}>{label}</span>
        {icon && <span style={{fontSize:20,filter:`drop-shadow(0 0 8px ${color}40)`}}>{icon}</span>}
      </div>
      <div style={{display:"flex",alignItems:"flex-end",gap:10}}>
        <span style={{fontSize:30,fontWeight:800,color:C.text,letterSpacing:-1,textShadow:`0 0 20px ${color}20`}}>{value}</span>
        {trend && <span style={{fontSize:12,fontWeight:700,color:trend>0?C.danger:C.success,marginBottom:5,display:"flex",alignItems:"center",gap:3}}>
          <span style={{fontSize:8}}>{trend>0?"▲":"▼"}</span>{Math.abs(trend)}%
        </span>}
      </div>
      {sub && <span style={{fontSize:11,color:C.textDim}}>{sub}</span>}
      {spark && <div style={{marginTop:2}}>{spark}</div>}
    </div>
  );
}

// ─── ENHANCED DEMAND + FORECAST CHART ───────────────────────
function DemandForecastChart({data, width=600}) {
  const h = 260;
  const pad = {top:14,right:14,bottom:36,left:48};
  const innerW = width - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const grouped = groupBy(data, 'dayIdx');
  const daily = Object.keys(grouped).sort((a,b)=>a-b).map(k => {
    const g = grouped[k];
    const di = +k;
    const isFut = di > TODAY_IDX;
    return {
      dayIdx:di, dateStr:g[0].dateStr, date:g[0].date,
      demand:sumBy(g,'demand'),
      sold:isFut ? 0 : sumBy(g,'sold'),
      lostSales:isFut ? 0 : sumBy(g,'lostSales'),
      stockouts:isFut ? 0 : g.filter(x=>x.stockout).length,
      isFuture:isFut
    };
  });

  // Split into historical and forecast
  const hist = daily.filter(d => d.dayIdx <= TODAY_IDX);
  const forecast = daily.filter(d => d.dayIdx >= TODAY_IDX); // overlap at today

  // Confidence band: widen as we go further into future
  const forecastWithBands = forecast.map((d,i) => {
    const spread = d.demand * 0.08 * (i + 1); // widens over time
    return {...d, upper: d.demand + spread, lower: Math.max(0, d.demand - spread)};
  });

  // Stockout risk zones in forecast
  const avgSold = meanBy(hist, 'sold');
  const forecastRisk = forecast.map(d => ({...d, riskLevel: d.demand > avgSold * 1.3 ? "high" : d.demand > avgSold * 1.1 ? "med" : "low"}));

  const allDemand = daily.map(d=>d.demand);
  const maxY = d3.max([...allDemand, ...forecastWithBands.map(d=>d.upper)]) * 1.12;
  const xS = d3.scaleLinear().domain([0,TOTAL_DAYS-1]).range([0,innerW]);
  const yS = d3.scaleLinear().domain([0,maxY]).range([innerH,0]);

  // Line generators
  const mkLine = (arr, yFn) => d3.line().x(d=>xS(d.dayIdx)).y(yFn).curve(d3.curveCatmullRom)(arr);
  const mkArea = (arr, y0Fn, y1Fn) => d3.area().x(d=>xS(d.dayIdx)).y0(y0Fn).y1(y1Fn).curve(d3.curveCatmullRom)(arr);

  // Gap fill: area between demand and sold (lost revenue zone)
  const gapArea = mkArea(hist, d=>yS(d.sold), d=>yS(d.demand));
  // Sold area fill
  const soldFill = mkArea(hist, ()=>innerH, d=>yS(d.sold));
  // Forecast confidence band
  const confBand = mkArea(forecastWithBands, d=>yS(d.lower), d=>yS(d.upper));

  const [hover,setHover]=useState(null);
  const todayX = xS(TODAY_IDX);

  return(
    <svg width={width} height={h} style={{overflow:"visible"}} onMouseLeave={()=>setHover(null)}>
      <defs>
        <linearGradient id="soldFillG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.success} stopOpacity={0.15}/><stop offset="100%" stopColor={C.success} stopOpacity={0.01}/></linearGradient>
        <linearGradient id="gapFillG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.danger} stopOpacity={0.2}/><stop offset="100%" stopColor={C.danger} stopOpacity={0.03}/></linearGradient>
        <linearGradient id="confBandG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.forecast} stopOpacity={0.18}/><stop offset="100%" stopColor={C.forecast} stopOpacity={0.03}/></linearGradient>
        <linearGradient id="todayLineG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.accent} stopOpacity={0.8}/><stop offset="50%" stopColor={C.accent} stopOpacity={0.4}/><stop offset="100%" stopColor={C.accent} stopOpacity={0}/></linearGradient>
        <filter id="glowL"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="glowF"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        {/* Future zone overlay gradient */}
        <linearGradient id="futureZone" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={C.forecast} stopOpacity={0.03}/><stop offset="100%" stopColor={C.forecast} stopOpacity={0.06}/></linearGradient>
      </defs>

      <g transform={`translate(${pad.left},${pad.top})`}>
        {/* Grid lines */}
        {[0,0.25,0.5,0.75,1].map(t=><g key={t}>
          <line x1={0} x2={innerW} y1={yS(maxY*t)} y2={yS(maxY*t)} stroke={C.border} strokeDasharray="3,3"/>
          <text x={-6} y={yS(maxY*t)+4} textAnchor="end" fill={C.textMuted} fontSize={9}>{fmtN(Math.round(maxY*t))}</text>
        </g>)}

        {/* Future zone background */}
        <rect x={todayX} y={0} width={innerW-todayX} height={innerH} fill="url(#futureZone)" rx={0}/>

        {/* Forecast confidence band */}
        <path d={confBand} fill="url(#confBandG)"/>

        {/* Gap area (lost revenue = demand - sold) */}
        <path d={gapArea} fill="url(#gapFillG)"/>

        {/* Sold area fill */}
        <path d={soldFill} fill="url(#soldFillG)"/>

        {/* Historical demand line */}
        <path d={mkLine(hist, d=>yS(d.demand))} fill="none" stroke={C.accent} strokeWidth={2.5} filter="url(#glowL)"/>

        {/* Historical sold line */}
        <path d={mkLine(hist, d=>yS(d.sold))} fill="none" stroke={C.success} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.85}/>

        {/* Forecast demand line */}
        <path d={mkLine(forecast, d=>yS(d.demand))} fill="none" stroke={C.forecast} strokeWidth={2.5} strokeDasharray="8,4" filter="url(#glowF)"/>

        {/* Forecast upper/lower bounds */}
        <path d={mkLine(forecastWithBands, d=>yS(d.upper))} fill="none" stroke={C.forecast} strokeWidth={0.8} strokeDasharray="3,3" opacity={0.4}/>
        <path d={mkLine(forecastWithBands, d=>yS(d.lower))} fill="none" stroke={C.forecast} strokeWidth={0.8} strokeDasharray="3,3" opacity={0.4}/>

        {/* Stockout dots on historical */}
        {hist.map((d,i)=>d.stockouts>2&&<circle key={`so-${i}`} cx={xS(d.dayIdx)} cy={yS(d.demand)} r={4.5} fill={C.danger} opacity={0.85} style={{filter:`drop-shadow(0 0 8px ${C.danger}90)`}}/>)}

        {/* Forecast risk indicators */}
        {forecastRisk.filter(d=>d.dayIdx>TODAY_IDX).map((d,i)=>{
          if(d.riskLevel==="low") return null;
          const col = d.riskLevel==="high" ? C.danger : C.warn;
          return <g key={`fr-${i}`}>
            <circle cx={xS(d.dayIdx)} cy={yS(d.demand)} r={4} fill="none" stroke={col} strokeWidth={1.5} opacity={0.8}/>
            <circle cx={xS(d.dayIdx)} cy={yS(d.demand)} r={1.5} fill={col} opacity={0.9}/>
          </g>;
        })}

        {/* TODAY vertical line */}
        <line x1={todayX} x2={todayX} y1={-6} y2={innerH+4} stroke="url(#todayLineG)" strokeWidth={2}/>
        <rect x={todayX-24} y={-14} width={48} height={16} rx={8} fill={C.accent} opacity={0.9}/>
        <text x={todayX} y={-3} textAnchor="middle" fill="#fff" fontSize={9} fontWeight={700}>TODAY</text>
        {/* Glow dot at today */}
        <circle cx={todayX} cy={yS(hist[hist.length-1]?.demand||0)} r={5} fill={C.accent} style={{filter:`drop-shadow(0 0 10px ${C.accent})`}}/>

        {/* "FORECAST" label */}
        <text x={todayX + (innerW-todayX)/2} y={-3} textAnchor="middle" fill={C.forecast} fontSize={10} fontWeight={700} opacity={0.7}>FORECAST →</text>

        {/* Hover zones */}
        {daily.map((d,i)=><rect key={`hv-${i}`} x={xS(d.dayIdx)-6} y={0} width={12} height={innerH} fill="transparent" onMouseEnter={()=>setHover(i)} style={{cursor:"crosshair"}}/>)}

        {/* Hover tooltip */}
        {hover!==null&&daily[hover]&&(()=>{
          const d = daily[hover];
          const isFut = d.isFuture;
          const band = forecastWithBands.find(f=>f.dayIdx===d.dayIdx);
          const risk = forecastRisk.find(f=>f.dayIdx===d.dayIdx);
          const ttW = isFut ? 165 : 155;
          const ttH = isFut ? 90 : 80;
          const rawX = xS(d.dayIdx)+14;
          const ttX = rawX + ttW > innerW ? xS(d.dayIdx) - ttW - 10 : rawX;
          return(
            <g>
              <line x1={xS(d.dayIdx)} x2={xS(d.dayIdx)} y1={0} y2={innerH} stroke={isFut?C.forecast:C.accent} strokeDasharray="2,2" opacity={0.35}/>
              <rect x={ttX} y={8} width={ttW} height={ttH} rx={10} fill="rgba(10,25,50,0.95)" stroke={isFut?`${C.forecast}40`:C.cardBorder}/>
              <text x={ttX+12} y={26} fill={C.text} fontSize={11} fontWeight={700}>{d.dateStr} {isFut?"(Forecast)":""}</text>
              <text x={ttX+12} y={42} fill={isFut?C.forecast:C.accent} fontSize={10}>{isFut?"Predicted":"Actual"} Demand: {fmtN(d.demand)}</text>
              {!isFut && <text x={ttX+12} y={56} fill={C.success} fontSize={10}>Sold: {fmtN(d.sold)} units</text>}
              {!isFut && <text x={ttX+12} y={70} fill={C.danger} fontSize={10}>Lost: {fmt$(d.lostSales)}</text>}
              {isFut && band && <text x={ttX+12} y={56} fill={C.textDim} fontSize={10}>Range: {fmtN(Math.round(band.lower))} – {fmtN(Math.round(band.upper))}</text>}
              {isFut && risk && <text x={ttX+12} y={70} fill={risk.riskLevel==="high"?C.danger:risk.riskLevel==="med"?C.warn:C.success} fontSize={10} fontWeight={600}>Stockout Risk: {risk.riskLevel==="high"?"HIGH":risk.riskLevel==="med"?"MEDIUM":"LOW"}</text>}
              {isFut && <text x={ttX+12} y={84} fill={C.textMuted} fontSize={9}>Confidence: ±{band?Math.round((band.upper-band.lower)/d.demand*50):0}%</text>}
            </g>
          );
        })()}

        {/* X-axis date labels */}
        {daily.filter((v,i)=>i%4===0).map((d,idx)=><text key={idx} x={xS(d.dayIdx)} y={innerH+18} textAnchor="middle" fill={d.isFuture?C.forecast+"90":C.textMuted} fontSize={9} fontWeight={d.dayIdx===TODAY_IDX?700:400}>{d.dateStr}</text>)}
      </g>
    </svg>
  );
}

// ─── REPLENISHMENT TABLE ─────────────────────────────────────
function ReplenishmentTable({data}) {
  const today = dates[TODAY_IDX];
  const todayData = data.filter(d=>d.date.getTime()===today.getTime() && d.stock!==null && d.stock < 15);
  const sorted = orderBy(todayData, ['lostSales'],['desc']).slice(0,8);
  return(
    <div style={{overflowX:"auto"}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
        <thead><tr style={{borderBottom:`1px solid ${C.cardBorder}`}}>
          {["Product","Store","Stock","Demand","Priority","Action"].map(h=><th key={h} style={{padding:"10px 12px",textAlign:"left",color:C.textMuted,fontWeight:600,fontSize:10,textTransform:"uppercase",letterSpacing:0.8}}>{h}</th>)}
        </tr></thead>
        <tbody>{sorted.map((r,i)=>{
          const urgency = r.stock===0?"critical":r.stock<5?"warning":"normal";
          const reorderQty = Math.round(r.demand * 3.5);
          return(
            <tr key={i} style={{borderBottom:`1px solid ${C.border}`,transition:"background 0.2s"}} onMouseEnter={e=>e.currentTarget.style.background=C.accentGlow} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <td style={{padding:"12px",color:C.text,fontWeight:500}}>{r.product}</td>
              <td style={{padding:"12px",color:C.textDim}}>{r.store.split(" ")[0]}</td>
              <td style={{padding:"12px"}}><span style={{color:urgency==="critical"?C.danger:urgency==="warning"?C.warn:C.text,fontWeight:700}}>{r.stock}</span></td>
              <td style={{padding:"12px",color:C.textDim}}>{r.demand}/day</td>
              <td style={{padding:"12px"}}><AnomalyBadge level={urgency}/></td>
              <td style={{padding:"12px"}}><span style={{background:`${C.accent}15`,color:C.accent,padding:"5px 12px",borderRadius:10,fontWeight:600,fontSize:11,border:`1px solid ${C.accent}25`,cursor:"pointer"}}>Order {reorderQty}</span></td>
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
    const recent = data.filter(d=>d.dayIdx>=TODAY_IDX-2 && !d.isFuture);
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
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {anomalies.map((a,i)=>{
        const isC = a.level==="critical";
        const col = isC ? C.danger : C.warn;
        return(
          <div key={i} className="animate-fade-in" style={{animationDelay:`${i*80}ms`,display:"flex",alignItems:"flex-start",gap:12,padding:"12px 16px",background:isC?C.dangerGlow:C.warnGlow,border:`1px solid ${col}20`,borderRadius:14,transition:"transform 0.2s",cursor:"default"}}
            onMouseEnter={e=>e.currentTarget.style.transform="translateX(4px)"}
            onMouseLeave={e=>e.currentTarget.style.transform="translateX(0)"}>
            <span style={{marginTop:4,width:8,height:8,borderRadius:4,background:col,flexShrink:0,boxShadow:`0 0 8px ${col}60`}}/>
            <div style={{flex:1}}>
              <div style={{fontSize:12,color:C.text,fontWeight:500}}>{a.msg}</div>
              <div style={{display:"flex",gap:14,marginTop:5}}>
                <span style={{fontSize:10,color:C.textMuted}}>Impact: <b style={{color:col}}>{a.impact}</b></span>
                <span style={{fontSize:10,color:C.textMuted}}>{a.time}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── BRAND BREAKDOWN ────────────────────────────────────────
function BrandBreakdown({data}) {
  const hist = data.filter(d=>!d.isFuture);
  const byBrand = groupBy(hist, 'brand');
  const summary = Object.entries(byBrand).map(([brand,rows])=>({brand,lost:sumBy(rows,'lostSales'),stockouts:rows.filter(r=>r.stockout).length}));
  const sorted = orderBy(summary,'lost','desc');
  const maxLost = d3.max(sorted,d=>d.lost);
  return(
    <div style={{display:"flex",flexDirection:"column",gap:12}}>
      {sorted.map((b,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:12}}>
          <span style={{width:80,fontSize:12,color:C.text,fontWeight:600,textAlign:"right"}}>{b.brand}</span>
          <div style={{flex:1,height:28,background:`${C.danger}08`,borderRadius:8,overflow:"hidden",position:"relative",border:`1px solid ${C.danger}10`}}>
            <div style={{height:"100%",width:`${(b.lost/maxLost)*100}%`,background:`linear-gradient(90deg,${C.danger}50,${C.danger}90)`,borderRadius:8,transition:"width 0.8s ease-out",boxShadow:`inset 0 1px 0 ${C.danger}30`}}/>
            <span style={{position:"absolute",right:10,top:6,fontSize:10,fontWeight:700,color:C.text,textShadow:"0 1px 3px rgba(0,0,0,0.5)"}}>{fmt$(b.lost)}</span>
          </div>
          <span style={{fontSize:10,color:C.textMuted,width:72,textAlign:"right"}}>{b.stockouts} events</span>
        </div>
      ))}
    </div>
  );
}

// ─── STORE HEATMAP ──────────────────────────────────────────
function StoreHeatmap({data}) {
  const hist = data.filter(d=>!d.isFuture);
  const byStore = groupBy(hist, 'store');
  const summary = Object.entries(byStore).map(([store,rows])=>{
    const total=rows.length; const outs=rows.filter(r=>r.stockout).length;
    return {store:store.split(" ").slice(0,2).join(" "),rate:((outs/total)*100),lost:sumBy(rows,'lostSales')};
  });
  const sorted = orderBy(summary,'rate','desc');
  const maxRate = d3.max(sorted,d=>d.rate);
  return(
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
      {sorted.map((s,i)=>{
        const intensity = s.rate/maxRate;
        const col = d3.interpolateRgb(C.warn,C.danger)(intensity);
        return(
          <div key={i} className="animate-fade-in" style={{animationDelay:`${i*60}ms`,padding:"14px 16px",borderRadius:14,background:`${C.danger}${Math.round(intensity*15+3).toString(16).padStart(2,'0')}`,border:`1px solid ${C.danger}${Math.round(intensity*30+5).toString(16).padStart(2,'0')}`,transition:"transform 0.2s",cursor:"default"}}
            onMouseEnter={e=>e.currentTarget.style.transform="scale(1.02)"}
            onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}>
            <div style={{fontSize:12,fontWeight:600,color:C.text}}>{s.store}</div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:8}}>
              <span style={{fontSize:22,fontWeight:800,color:col,textShadow:`0 0 12px ${col}40`}}>{s.rate.toFixed(1)}%</span>
              <span style={{fontSize:10,color:C.textMuted,alignSelf:"flex-end"}}>{fmt$(s.lost)} lost</span>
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
    {icon:"📈",title:"Forecast Accuracy Alert",body:"Our 7-day forecast for Dairy at Disco Recoleta achieved 94.2% accuracy this week, but Bakery at DIA San Telmo dropped to 78%. We're adjusting for a detected local promo event.",tag:"Model Health"},
  ];
  return(
    <div style={{display:"flex",flexDirection:"column",gap:14}}>
      {insights.map((ins,i)=>(
        <div key={i} className="card-glass animate-fade-in" style={{animationDelay:`${i*120}ms`,padding:"18px 20px",position:"relative",overflow:"hidden",cursor:"default",transition:"transform 0.2s"}}
          onMouseEnter={e=>e.currentTarget.style.transform="translateY(-2px)"}
          onMouseLeave={e=>e.currentTarget.style.transform="translateY(0)"}>
          <div style={{position:"absolute",top:-10,right:-10,width:100,height:100,background:`radial-gradient(circle,${C.purple}08,transparent)`,borderRadius:"50%",pointerEvents:"none"}}/>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <span style={{fontSize:20,filter:"drop-shadow(0 0 8px rgba(167,139,250,0.3))"}}>{ins.icon}</span>
            <span style={{fontSize:13,fontWeight:700,color:C.text}}>{ins.title}</span>
            <span style={{marginLeft:"auto",fontSize:9,fontWeight:700,color:C.purple,background:`${C.purple}15`,padding:"3px 10px",borderRadius:20,border:`1px solid ${C.purple}20`}}>{ins.tag}</span>
          </div>
          <p style={{fontSize:12,lineHeight:1.7,color:C.textDim,margin:0}}>{ins.body}</p>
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
  const filledAngle = startAngle + (recoverable/100)*(endAngle-startAngle);
  const bgArc = d3.arc()({innerRadius:r-8,outerRadius:r,startAngle:startAngle+Math.PI/2,endAngle:endAngle+Math.PI/2});
  const fillArc = d3.arc()({innerRadius:r-8,outerRadius:r,startAngle:startAngle+Math.PI/2,endAngle:filledAngle+Math.PI/2});
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
      <svg width={140} height={110}>
        <defs>
          <linearGradient id="gaugeG" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={C.warn}/><stop offset="100%" stopColor={C.success}/></linearGradient>
          <filter id="gaugeGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <g transform={`translate(${cx},${cy})`}>
          <path d={bgArc} fill={`${C.accent}15`}/>
          <path d={fillArc} fill="url(#gaugeG)" filter="url(#gaugeGlow)"/>
        </g>
        <text x={cx} y={cy+5} textAnchor="middle" fill={C.text} fontSize={28} fontWeight={800} style={{textShadow:`0 0 16px ${C.success}30`}}>{recoverable}%</text>
        <text x={cx} y={cy+22} textAnchor="middle" fill={C.textMuted} fontSize={9}>recoverable</text>
      </svg>
      <div style={{textAlign:"center",marginTop:6}}>
        <div style={{fontSize:11,color:C.textDim}}>With SimplePilot AI layer</div>
        <div style={{fontSize:20,fontWeight:800,color:C.success,marginTop:3,textShadow:`0 0 12px ${C.success}30`}}>{fmt$(Math.round(totalLostRevenue*0.72))}</div>
        <div style={{fontSize:10,color:C.textMuted}}>estimated monthly recovery</div>
      </div>
    </div>
  );
}

// ─── HEADER LOGO ────────────────────────────────────────────
function HeaderLogo() {
  return (
    <div style={{display:"flex",alignItems:"center",gap:12}}>
      <div style={{position:"relative",width:38,height:38}}>
        <div style={{position:"absolute",inset:-3,borderRadius:12,background:`linear-gradient(135deg,${C.accent}40,${C.purple}40)`,animation:"glow-breathe 4s ease-in-out infinite"}}/>
        <img src={logo} alt="SimplePilot" style={{width:38,height:38,position:"relative",zIndex:1,filter:`drop-shadow(0 0 12px ${C.accent}50)`}}/>
      </div>
      <div>
        <div style={{fontSize:16,fontWeight:800,letterSpacing:-0.5,color:C.text}}>SimplePilot</div>
        <div style={{fontSize:9,color:C.accent,fontWeight:600,textTransform:"uppercase",letterSpacing:2}}>Retail Intelligence</div>
      </div>
    </div>
  );
}

// ─── NAV TAB ───────────────────────────────────────────────
function Tab({label,active,onClick,icon}) {
  return(
    <button onClick={onClick} style={{display:"flex",alignItems:"center",gap:7,padding:"9px 18px",borderRadius:12,border:active?`1px solid ${C.accent}30`:"1px solid transparent",background:active?`${C.accent}12`:"transparent",color:active?C.accent:C.textMuted,fontSize:12,fontWeight:active?700:500,cursor:"pointer",transition:"all 0.25s",letterSpacing:active?0.3:0,position:"relative",overflow:"hidden"}}
      onMouseEnter={e=>{if(!active)e.currentTarget.style.background=`${C.accent}08`;e.currentTarget.style.color=C.accent;}}
      onMouseLeave={e=>{if(!active){e.currentTarget.style.background="transparent";e.currentTarget.style.color=C.textMuted;}}}>
      {active && <div style={{position:"absolute",bottom:0,left:"20%",right:"20%",height:2,background:C.accent,borderRadius:1,boxShadow:`0 0 8px ${C.accent}`}}/>}
      <span style={{fontSize:14}}>{icon}</span>{label}
    </button>
  );
}

// ─── SECTION HEADER ─────────────────────────────────────────
function SectionHeader({title, sub, badge, badgeColor}) {
  return (
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
      <div>
        <div style={{fontSize:15,fontWeight:700,color:C.text}}>{title}</div>
        {sub && <div style={{fontSize:11,color:C.textMuted,marginTop:2}}>{sub}</div>}
      </div>
      {badge && <span style={{fontSize:10,background:`${badgeColor||C.accent}15`,color:badgeColor||C.accent,padding:"5px 14px",borderRadius:20,fontWeight:700,border:`1px solid ${badgeColor||C.accent}25`,letterSpacing:0.3}}>{badge}</span>}
    </div>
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
    const measure = () => {
      if(chartRef.current){
        const w = chartRef.current.getBoundingClientRect().width;
        if(w > 0) setChartW(Math.min(w, 900));
      }
    };
    measure();
    const obs=new ResizeObserver(()=>measure());
    if(chartRef.current)obs.observe(chartRef.current);
    return()=>obs.disconnect();
  },[view]);

  const filtered = useMemo(()=>{
    let d = storeProductData;
    if(brand!=="All") d=d.filter(r=>r.brand===brand);
    if(store!=="All") d=d.filter(r=>r.store===store);
    return d;
  },[brand,store]);

  const histFiltered = filtered.filter(d=>!d.isFuture);
  const fLost=Math.round(sumBy(histFiltered,'lostSales'));
  const fSold=Math.round(sumBy(histFiltered,r=>r.sold*r.price));
  const fStockouts=histFiltered.filter(d=>d.stockout).length;
  const fRate=((fStockouts/histFiltered.length)*100).toFixed(1);
  const dailyLost = Array.from({length:HIST_DAYS},(unused,i)=>sumBy(histFiltered.filter(r=>r.dayIdx===i),'lostSales'));
  const dailySold = Array.from({length:HIST_DAYS},(unused,i)=>sumBy(histFiltered.filter(r=>r.dayIdx===i),r=>r.sold*r.price));

  const selectStyle = {background:"rgba(14,36,64,0.8)",color:C.text,border:`1px solid ${C.cardBorder}`,borderRadius:10,padding:"7px 12px",fontSize:11,cursor:"pointer",backdropFilter:"blur(8px)",outline:"none"};

  return(
    <div style={{minHeight:"100vh",background:C.bgGradient,color:C.text,fontFamily:"'Inter',-apple-system,system-ui,sans-serif",position:"relative"}}>
      <InjectStyles/>
      <AnimatedBg/>

      {/* HEADER */}
      <div style={{position:"sticky",top:0,zIndex:50,padding:"14px 28px",borderBottom:`1px solid ${C.border}`,background:"rgba(12,25,41,0.85)",backdropFilter:"blur(20px)",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:12}}>
        <HeaderLogo/>
        <div style={{display:"flex",gap:4,background:"rgba(14,36,64,0.5)",padding:4,borderRadius:14,border:`1px solid ${C.cardBorder}`,backdropFilter:"blur(8px)"}}>
          <Tab label="Dashboard" icon="📊" active={view==="dashboard"} onClick={()=>setView("dashboard")}/>
          <Tab label="Replenishment" icon="📦" active={view==="replenishment"} onClick={()=>setView("replenishment")}/>
          <Tab label="AI Insights" icon="🧠" active={view==="insights"} onClick={()=>setView("insights")}/>
          <Tab label="Anomalies" icon="⚡" active={view==="anomalies"} onClick={()=>setView("anomalies")}/>
        </div>
        <div style={{display:"flex",gap:8}}>
          <select value={brand} onChange={e=>setBrand(e.target.value)} style={selectStyle}>
            <option value="All">All Brands</option>
            {BRANDS.map(b=><option key={b} value={b}>{b}</option>)}
          </select>
          <select value={store} onChange={e=>setStore(e.target.value)} style={selectStyle}>
            <option value="All">All Stores</option>
            {STORES.map(s=><option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {/* CONTENT */}
      <div style={{position:"relative",zIndex:1,padding:"24px 28px",maxWidth:1120,margin:"0 auto"}}>
        {/* KPIs */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginBottom:24}}>
          <KpiCard label="Lost Revenue" value={fmt$(fLost)} sub="From stockouts (historical)" color={C.danger} icon="💸" trend={8.2} spark={<SparkLine data={dailyLost} color={C.danger} filled/>} delay={0}/>
          <KpiCard label="Total Sales" value={fmt$(fSold)} sub="Successfully fulfilled" color={C.success} icon="✅" trend={-2.1} spark={<SparkLine data={dailySold} color={C.success} filled/>} delay={80}/>
          <KpiCard label="Stockout Rate" value={`${fRate}%`} sub={`${fStockouts} events detected`} color={C.warn} icon="⚠️" delay={160}/>
          <KpiCard label="Fill Rate" value={`${(100-parseFloat(fRate)).toFixed(1)}%`} sub="Order fulfillment" color={C.accent} icon="📈" delay={240}/>
        </div>

        {view==="dashboard" && (
          <>
            <div ref={chartRef} className="card-glass animate-fade-in" style={{padding:"24px",marginBottom:20}}>
              <SectionHeader title="Demand Intelligence" sub="Historical actuals + AI-powered 10-day forecast with confidence bands"/>
              <div style={{display:"flex",gap:20,marginBottom:14,flexWrap:"wrap"}}>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:14,height:2,background:C.accent,display:"inline-block",borderRadius:1,boxShadow:`0 0 6px ${C.accent}`}}/>Actual Demand</span>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:14,height:2,background:C.success,display:"inline-block",borderRadius:1}}/>Fulfilled (Sold)</span>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:14,height:2,background:C.forecast,display:"inline-block",borderRadius:1,borderTop:"2px dashed transparent"}}/>Forecasted Demand</span>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:16,height:10,background:`${C.forecast}25`,display:"inline-block",borderRadius:2,border:`1px solid ${C.forecast}40`}}/>Confidence Band</span>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:10,height:10,background:`${C.danger}30`,display:"inline-block",borderRadius:2}}/>Lost Revenue Gap</span>
                <span style={{fontSize:10,display:"flex",alignItems:"center",gap:5,color:C.textDim}}><span style={{width:7,height:7,borderRadius:4,background:C.danger,display:"inline-block",boxShadow:`0 0 6px ${C.danger}80`}}/>Stockout / Risk</span>
              </div>
              <DemandForecastChart data={filtered} width={chartW-50}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18}}>
              <div className="card-glass animate-fade-in" style={{padding:"22px",animationDelay:"100ms"}}>
                <SectionHeader title="Lost Revenue by Brand" sub="Which brands are bleeding most"/>
                <BrandBreakdown data={filtered}/>
              </div>
              <div className="card-glass animate-fade-in" style={{padding:"22px",animationDelay:"200ms"}}>
                <SectionHeader title="Stockout Rate by Store" sub="Heat map of problem locations"/>
                <StoreHeatmap data={filtered}/>
              </div>
            </div>
          </>
        )}

        {view==="replenishment" && (
          <div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:18}}>
            <div className="card-glass animate-fade-in" style={{padding:"22px"}}>
              <SectionHeader title="AI-Powered Replenishment Orders" sub="Priority-ranked by revenue impact" badge="AUTO-GENERATED" badgeColor={C.success}/>
              <ReplenishmentTable data={filtered}/>
            </div>
            <div className="card-glass animate-fade-in" style={{padding:"22px",display:"flex",flexDirection:"column",alignItems:"center",animationDelay:"100ms"}}>
              <SectionHeader title="Recovery Potential" sub="What our AI can save you"/>
              <RecoveryGauge/>
            </div>
          </div>
        )}

        {view==="insights" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18}}>
            <div>
              <div style={{fontSize:15,fontWeight:700,marginBottom:4}}>AI-Generated Insights</div>
              <div style={{fontSize:11,color:C.textMuted,marginBottom:16}}>Patterns your team cannot see manually</div>
              <AIInsightPanel/>
            </div>
            <div className="card-glass animate-fade-in" style={{padding:"22px",animationDelay:"100ms"}}>
              <SectionHeader title="Recovery Potential" sub="Estimated impact of AI recommendations"/>
              <RecoveryGauge/>
              <div style={{marginTop:24,padding:18,background:`${C.accent}06`,borderRadius:14,border:`1px solid ${C.accent}15`}}>
                <div style={{fontSize:12,fontWeight:700,color:C.accent,marginBottom:8}}>How it works</div>
                <div style={{fontSize:11,color:C.textDim,lineHeight:1.8}}>
                  Our ML models analyze demand patterns, seasonality, promotions, weather, and cross-category effects to generate forecasts 3-14 days ahead. Replenishment recommendations are optimized for cost, shelf life, and supplier constraints.
                </div>
              </div>
            </div>
          </div>
        )}

        {view==="anomalies" && (
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18}}>
            <div className="card-glass animate-fade-in" style={{padding:"22px"}}>
              <SectionHeader title="Live Anomaly Detection" sub="Real-time alerts requiring attention" badge="LIVE" badgeColor={C.danger}/>
              <AnomalyFeed data={filtered}/>
            </div>
            <div>
              <div className="card-glass animate-fade-in" style={{padding:"22px",marginBottom:18,animationDelay:"100ms"}}>
                <SectionHeader title="Stockout Heatmap" sub="Store-level risk assessment"/>
                <StoreHeatmap data={filtered}/>
              </div>
              <div className="card-glass animate-fade-in" style={{padding:"22px",animationDelay:"200ms"}}>
                <SectionHeader title="Brand Risk Exposure" sub="Revenue at risk by brand"/>
                <BrandBreakdown data={filtered}/>
              </div>
            </div>
          </div>
        )}

        {/* FOOTER */}
        <div style={{marginTop:28,padding:"18px 0",borderTop:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <img src={logo} alt="" style={{width:16,height:16,opacity:0.5}}/>
            <span style={{fontSize:10,color:C.textMuted}}>SimplePilot Retail Intelligence • Demo Environment • Simulated Data</span>
          </div>
          <span style={{fontSize:10,color:C.textMuted}}>Last sync: {new Date().toLocaleTimeString()}</span>
        </div>
      </div>
    </div>
  );
}


