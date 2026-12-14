/* Catálogo de planos de construcción: especialidades, símbolos, generadores automáticos,
   rótulo y leyenda. Trabaja sobre el editor CAD de app.html a través de window.CADX.
   Coordenadas de hoja en mm (A3 420×297, y hacia abajo). Medidas reales en cm. */
(()=>{
'use strict';
const X=window.CADX;if(!X)return;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const hoy=()=>{const d=new Date();return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear()};

/* ---------- primitivas ---------- */
const Ln=(x1,y1,x2,y2,ly,w=.25,d=0)=>({t:'l',x1,y1,x2,y2,ly,w,d});
const Ci=(x,y,r,ly,f=0,w=.25)=>({t:'c',x,y,r,ly,f,w});
const Tx=(x,y,s,h,ly,a='l',r=0,b=0)=>({t:'t',x,y,s:String(s),h,ly,a,r,b});
const Rc=(x,y,w,h,ly,lw=.25,d=0)=>[Ln(x,y,x+w,y,ly,lw,d),Ln(x+w,y,x+w,y+h,ly,lw,d),Ln(x+w,y+h,x,y+h,ly,lw,d),Ln(x,y+h,x,y,ly,lw,d)];
const Pl=(p,ly,w=.25,cl=1,d=0)=>{const o=[];for(let i=0;i+1<p.length;i++)o.push(Ln(p[i][0],p[i][1],p[i+1][0],p[i+1][1],ly,w,d));if(cl&&p.length>2)o.push(Ln(p.at(-1)[0],p.at(-1)[1],p[0][0],p[0][1],ly,w,d));return o};
const Arc=(cx,cy,r,a1,a2,ly,w=.2,n=14)=>{const o=[];for(let i=0;i<n;i++){const u=(a1+(a2-a1)*i/n)*Math.PI/180,v=(a1+(a2-a1)*(i+1)/n)*Math.PI/180;o.push(Ln(cx+r*Math.cos(u),cy+r*Math.sin(u),cx+r*Math.cos(v),cy+r*Math.sin(v),ly,w))}return o};
const El=(cx,cy,rx,ry,ly,w=.2,n=28)=>{const p=[];for(let i=0;i<n;i++){const a=i/n*2*Math.PI;p.push([cx+rx*Math.cos(a),cy+ry*Math.sin(a)])}return Pl(p,ly,w)};
const X2=(x,y,r,ly,w=.2)=>[Ln(x-r,y-r,x+r,y+r,ly,w),Ln(x-r,y+r,x+r,y-r,ly,w)];
const Bow=(ly,w=.25,s=2)=>[Ln(-s,-s*.6,s,s*.6,ly,w),Ln(s,s*.6,s,-s*.6,ly,w),Ln(s,-s*.6,-s,s*.6,ly,w),Ln(-s,s*.6,-s,-s*.6,ly,w)];
const Arrow=(x1,y1,x2,y2,ly,w=.25,s=1.4,both=0)=>{const a=Math.atan2(y2-y1,x2-x1),h=(x,y,b)=>[Ln(x,y,x-s*Math.cos(b-.4),y-s*Math.sin(b-.4),ly,w),Ln(x,y,x-s*Math.cos(b+.4),y-s*Math.sin(b+.4),ly,w)];return[Ln(x1,y1,x2,y2,ly,w),...h(x2,y2,a),...(both?h(x1,y1,a+Math.PI):[])]};

/* gira (grados, horario en pantalla), escala y traslada; los textos quedan derechos */
function tf(ents,ox,oy,rot=0,sc=1){
  const a=rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a),P=(x,y)=>[ox+(x*c-y*s)*sc,oy+(x*s+y*c)*sc];
  return ents.map(e=>{
    if(e.t==='l'){const[a1,b1]=P(e.x1,e.y1),[a2,b2]=P(e.x2,e.y2);return{...e,x1:a1,y1:b1,x2:a2,y2:b2}}
    const[a1,b1]=P(e.x,e.y);return e.t==='c'?{...e,x:a1,y:b1,r:e.r*sc}:{...e,x:a1,y:b1};
  });
}
function bbox(ents){let b={x1:1e9,y1:1e9,x2:-1e9,y2:-1e9};const a=(x,y)=>{b.x1=Math.min(b.x1,x);b.y1=Math.min(b.y1,y);b.x2=Math.max(b.x2,x);b.y2=Math.max(b.y2,y)};
  for(const e of ents){if(e.t==='l'){a(e.x1,e.y1);a(e.x2,e.y2)}else if(e.t==='c'){a(e.x-e.r,e.y-e.r);a(e.x+e.r,e.y+e.r)}else{const w=e.s.length*e.h*.75,x0=e.a==='c'?e.x-w/2:e.a==='r'?e.x-w:e.x;a(x0,e.y-e.h);a(x0+w,e.y)}}
  if(b.x1>b.x2)b={x1:-1,y1:-1,x2:1,y2:1};return b}
const fit=(s,h,w)=>{s=String(s??'');const n=Math.max(1,Math.floor(w/(h*.78)));return s.length>n?s.slice(0,n-1)+'…':s};
const wrap=(s,h,w)=>{const n=Math.max(4,Math.floor(w/(h*.74))),out=[];for(const par of String(s||'').split('\n')){let l='';for(const word of par.split(/\s+/)){if((l+' '+word).trim().length>n){if(l)out.push(l);l=word}else l=(l+' '+word).trim()}out.push(l)}return out};
const m2=v=>(+v).toFixed(2);

/* ---------- símbolos (u:'mm' tamaño fijo en la hoja · u:'cm' tamaño real) ---------- */
const SY={};
const sym=(k,n,u,ly,d,o={})=>SY[k]={k,n,u,ly,d,...o};
// Arquitectura (tamaño real)
const puerta=w=>ly=>[...Rc(0,-w,4,w,ly,.25),...Arc(0,0,w,-90,0,ly,.15,16)];
sym('p70','Puerta 0.70','cm','PUERTAS',puerta(70));
sym('p80','Puerta 0.80','cm','PUERTAS',puerta(80));
sym('p90','Puerta 0.90','cm','PUERTAS',puerta(90));
sym('p100','Puerta 1.00 (principal)','cm','PUERTAS',puerta(100));
sym('pdob','Puerta doble 1.40','cm','PUERTAS',ly=>[...Rc(0,-70,4,70,ly),...Arc(0,0,70,-90,0,ly,.15),...Rc(136,-70,4,70,ly),...Arc(140,0,70,180,270,ly,.15)]);
sym('pcorr','Puerta corrediza 1.60','cm','PUERTAS',ly=>[...Rc(0,-4,85,3,ly),...Rc(75,1,85,3,ly),...Arrow(20,-9,60,-9,ly,.15,4)]);
const ventana=w=>ly=>[...Rc(0,-7.5,w,15,ly,.25),Ln(0,-2,w,-2,ly,.15),Ln(0,2,w,2,ly,.15)];
sym('v100','Ventana 1.00','cm','VENTANAS',ventana(100));
sym('v150','Ventana 1.50','cm','VENTANAS',ventana(150));
sym('v200','Ventana 2.00','cm','VENTANAS',ventana(200));
sym('esc','Escalera recta 1.00 × 3.00','cm','ESCALERAS',ly=>{const o=[...Rc(0,0,100,300,ly,.3)];for(let i=1;i<12;i++)o.push(Ln(0,i*25,100,i*25,ly,.15));o.push(...Arrow(50,290,50,15,ly,.2,8));o.push(Tx(55,296,'SUBE',1.4,'TEXTO'));return o});
sym('wc','Inodoro','cm','MOBILIARIO',ly=>[...Rc(-22,0,44,18,ly),...El(0,45,19,26,ly)]);
sym('lav','Lavatorio','cm','MOBILIARIO',ly=>[...Rc(-27,0,54,45,ly),...El(0,24,19,14,ly),Ci(0,8,1.5,ly)]);
sym('duc','Ducha 0.90 × 0.90','cm','MOBILIARIO',ly=>[...Rc(0,0,90,90,ly),...X2(45,45,45,ly,.12),Ci(45,45,4,ly)]);
sym('cama2','Cama 2 plazas','cm','MOBILIARIO',ly=>[...Rc(0,0,150,190,ly),...Rc(10,8,60,30,ly,.15),...Rc(80,8,60,30,ly,.15),Ln(0,55,150,55,ly,.15)]);
sym('cama1','Cama 1 plaza','cm','MOBILIARIO',ly=>[...Rc(0,0,100,190,ly),...Rc(15,8,70,30,ly,.15),Ln(0,55,100,55,ly,.15)]);
sym('mesa4','Comedor 4 sillas','cm','MOBILIARIO',ly=>[...Rc(0,0,120,80,ly),...Rc(15,-45,40,40,ly,.15),...Rc(65,-45,40,40,ly,.15),...Rc(15,85,40,40,ly,.15),...Rc(65,85,40,40,ly,.15)]);
sym('sofa','Sofá 3 cuerpos','cm','MOBILIARIO',ly=>[...Rc(0,0,200,85,ly),Ln(0,20,200,20,ly,.15),...Rc(0,20,18,65,ly,.15),...Rc(182,20,18,65,ly,.15)]);
sym('coc','Cocina y lavadero','cm','MOBILIARIO',ly=>[...Rc(0,0,240,60,ly),...Rc(20,10,70,40,ly,.15),Ci(55,30,2,ly),...Rc(150,5,70,50,ly,.15),Ci(167,18,7,ly),Ci(203,18,7,ly),Ci(167,42,7,ly),Ci(203,42,7,ly)]);
sym('auto','Estacionamiento 2.50 × 5.00','cm','MOBILIARIO',ly=>[...Rc(0,0,250,500,ly,.15,1),...Rc(35,60,180,400,ly,.2),Ln(35,160,215,160,ly,.15),Ln(35,380,215,380,ly,.15)]);
// Comunes (tamaño fijo)
sym('norte','Norte','mm','TEXTO',ly=>[Ci(0,0,6,ly,0,.25),...Pl([[0,-6],[2.4,3],[0,1.4],[-2.4,3]],ly,.3),Tx(0,-7.5,'N',3,ly,'c',0,1)]);
sym('nivel','Nivel de piso','mm','TEXTO',(ly,L)=>[...Pl([[0,0],[-2,-2.6],[2,-2.6]],ly,.25),Ln(-2,0,14,0,ly,.2),Tx(3,-1,L||'NPT +0.00',2,ly)],{lbl:'NPT +0.00'});
sym('corte','Indicador de corte','mm','TEXTO',(ly,L)=>[Ci(0,0,4,ly,0,.3),Ln(-4,0,4,0,ly,.2),Tx(0,-.8,L||'A',2.2,ly,'c',0,1),Tx(0,3.2,'-',1.6,ly,'c'),...Arrow(0,-4,0,-9,ly,.3,1.6)],{lbl:'A'});
sym('eje','Eje con burbuja','mm','EJES',(ly,L)=>[Ci(0,0,4,ly,0,.3),Tx(0,1.2,L||'1',3,ly,'c',0,1),Ln(0,4,0,14,ly,.15,2)],{lbl:'1'});
sym('etq','Etiqueta / rótulo de ambiente','mm','TEXTO',(ly,L)=>[Tx(0,0,L||'SALA',2.5,ly,'c',0,1),Ln(-12,1.4,12,1.4,ly,.2)],{lbl:'SALA'});
// Estructuras
const colu=(b,h)=>ly=>[...Rc(-b/2,-h/2,b,h,ly,.35),Ln(-b/2,-h/2,b/2,h/2,ly,.15),Ln(-b/2,h/2,b/2,-h/2,ly,.15)];
sym('c25','Columna 0.25 × 0.25','cm','COLUMNAS',colu(25,25));
sym('c30','Columna 0.30 × 0.30','cm','COLUMNAS',colu(30,30));
sym('c2550','Columna 0.25 × 0.50','cm','COLUMNAS',colu(25,50));
sym('z120','Zapata 1.20 × 1.20','cm','ZAPATAS',ly=>[...Rc(-60,-60,120,120,ly,.25,1),...colu(30,30)('COLUMNAS')]);
sym('z150','Zapata 1.50 × 1.50','cm','ZAPATAS',ly=>[...Rc(-75,-75,150,150,ly,.25,1),...colu(30,30)('COLUMNAS')]);
sym('losa','Dirección de losa aligerada','mm','LOSAS',(ly,L)=>[...Arrow(-10,0,10,0,ly,.3,1.6,1),Ln(-10,-2,-10,2,ly,.2),Ln(10,-2,10,2,ly,.2),Tx(0,-1.4,L||'h = 0.20',1.8,ly,'c')],{lbl:'h = 0.20'});
// Eléctricas
sym('luz','Salida de techo (centro de luz)','mm','ALUMBRADO',ly=>[Ci(0,0,2,ly),...X2(0,0,1.4,ly)]);
sym('braq','Braquete de pared','mm','ALUMBRADO',ly=>[...Arc(0,0,2.2,180,360,ly,.25,10),Ln(-2.2,0,2.2,0,ly,.3),...X2(0,-1,.8,ly,.15)]);
sym('fluo','Luminaria lineal LED','mm','ALUMBRADO',ly=>[...Rc(-4.5,-1.1,9,2.2,ly),Ln(-4.5,0,4.5,0,ly,.15)]);
sym('spot','Spot empotrado','mm','ALUMBRADO',ly=>[Ci(0,0,1.6,ly),Ci(0,0,.6,ly,1)]);
sym('s1','Interruptor simple','mm','ALUMBRADO',ly=>[Ci(0,0,.9,ly,1),Ln(.6,-.6,2.6,-2.6,ly),Ln(2.6,-2.6,3.4,-1.8,ly)]);
sym('s2','Interruptor doble','mm','ALUMBRADO',ly=>[Ci(0,0,.9,ly,1),Ln(.6,-.6,2.8,-2.8,ly),Ln(2.8,-2.8,3.6,-2,ly),Ln(2,-2,2.8,-1.2,ly)]);
sym('s3','Interruptor de conmutación','mm','ALUMBRADO',ly=>[Ci(0,0,.9,ly,1),Ln(.6,-.6,2.6,-2.6,ly),Ln(2.6,-2.6,3.4,-1.8,ly),Ln(-.6,.6,-2.6,2.6,ly),Ln(-2.6,2.6,-3.4,1.8,ly)]);
sym('tom','Tomacorriente doble','mm','TOMACORRIENTES',ly=>[Ci(0,0,1.8,ly),Ln(-.6,-1,-.6,1,ly),Ln(.6,-1,.6,1,ly)]);
sym('tomt','Tomacorriente con línea a tierra','mm','TOMACORRIENTES',ly=>[Ci(0,0,1.8,ly),Ln(-.6,-1,-.6,1,ly),Ln(.6,-1,.6,1,ly),Ln(0,1.8,0,3,ly),Ln(-1,3,1,3,ly),Ln(-.6,3.6,.6,3.6,ly)]);
sym('tome','Tomacorriente estanco (exterior)','mm','TOMACORRIENTES',ly=>[Ci(0,0,1.8,ly),Ln(-.6,-1,-.6,1,ly),Ln(.6,-1,.6,1,ly),Tx(0,4.4,'IP',1.3,ly,'c')]);
sym('cocel','Salida para cocina eléctrica','mm','TOMACORRIENTES',ly=>[...Rc(-2,-2,4,4,ly),Tx(0,.7,'CE',1.4,ly,'c',0,1)]);
sym('td','Tablero de distribución','mm','TABLEROS',(ly,L)=>[...Rc(-3.5,-1.6,7,3.2,ly,.3),Ln(-3.5,1.6,3.5,-1.6,ly,.2),Ln(-1.8,1.6,3.5,-.8,ly,.15),Ln(0,1.6,3.5,0,ly,.15),Ln(1.8,1.6,3.5,.8,ly,.15),Tx(0,-2.4,L||'TD',1.6,ly,'c',0,1)],{lbl:'TD'});
sym('med','Medidor de energía','mm','TABLEROS',ly=>[Ci(0,0,2.4,ly),Tx(0,.6,'kWh',1.1,ly,'c',0,1)]);
sym('pat','Pozo a tierra','mm','TIERRA',ly=>[Ci(0,0,2.8,ly,0,.3),Ln(0,-1.8,0,0,ly),Ln(-1.6,0,1.6,0,ly),Ln(-1.1,.8,1.1,.8,ly),Ln(-.5,1.6,.5,1.6,ly)]);
sym('caja','Caja de pase','mm','CIRCUITOS',ly=>[...Rc(-1.6,-1.6,3.2,3.2,ly),...X2(0,0,1.6,ly,.15)]);
sym('emer','Luz de emergencia','mm','EMERGENCIA',ly=>[...Rc(-3,-1.3,6,2.6,ly),Tx(0,.7,'E',1.8,ly,'c',0,1)]);
sym('timb','Timbre','mm','TOMACORRIENTES',ly=>[...Arc(0,0,1.8,180,360,ly),Ln(-1.8,0,1.8,0,ly),Ln(0,0,0,1.5,ly)]);
// Sanitarias
sym('af','Salida de agua fría','mm','AGUA FRIA',ly=>[Ci(0,0,1.1,ly,1),Ln(1.1,0,3,0,ly)]);
sym('ac','Salida de agua caliente','mm','AGUA CALIENTE',ly=>[Ci(0,0,1.1,ly,1),Ln(1.1,0,3,0,ly,.25,1)]);
sym('valv','Válvula compuerta','mm','AGUA FRIA',ly=>Bow(ly));
sym('vchk','Válvula check','mm','AGUA FRIA',ly=>[...Bow(ly),Ln(0,-2.4,0,2.4,ly,.15)]);
sym('medag','Medidor de agua','mm','AGUA FRIA',ly=>[Ci(0,0,2.2,ly),Tx(0,.8,'M',2,ly,'c',0,1)]);
sym('grifo','Grifo de riego','mm','AGUA FRIA',ly=>[Ci(0,0,1.4,ly),Ln(1.4,0,3.4,0,ly),Ln(3.4,0,3.4,1.8,ly)]);
sym('sum','Sumidero','mm','DESAGUE',ly=>[Ci(0,0,2,ly,0,.3),...X2(0,0,1.4,ly,.15)]);
sym('rr','Registro roscado','mm','DESAGUE',ly=>[Ci(0,0,1.8,ly),Ci(0,0,.7,ly,1)]);
sym('cr','Caja de registro','mm','DESAGUE',(ly,L)=>[...Rc(-3,-2,6,4,ly,.3),Ln(-3,-2,3,2,ly,.15),Tx(0,-2.8,L||'CR 12"x24"',1.3,ly,'c')],{lbl:'CR 12"x24"'});
sym('mont','Montante (tubería vertical)','mm','DESAGUE',ly=>[Ci(0,0,1.6,ly,0,.3),Ci(0,0,.5,ly,1)]);
sym('vent','Sombrero de ventilación','mm','VENTILACION',ly=>[Ci(0,0,1.6,ly),Tx(0,.6,'V',1.6,ly,'c',0,1)]);
sym('terma','Terma eléctrica','mm','AGUA CALIENTE',ly=>[Ci(0,0,3,ly,0,.3),Tx(0,.7,'TE',1.8,ly,'c',0,1)]);
sym('cist','Cisterna / tanque','mm','AGUA FRIA',(ly,L)=>[...Rc(-6,-4,12,8,ly,.35),...X2(0,0,4,ly,.12),Tx(0,6.5,L||'CISTERNA',1.5,ly,'c')],{lbl:'CISTERNA'});
sym('bomba','Electrobomba','mm','AGUA FRIA',ly=>[Ci(0,0,2.2,ly),...Pl([[-1.3,-1.3],[1.6,0],[-1.3,1.3]],ly,.2)]);
// Gas
sym('gpto','Punto de consumo de gas','mm','PUNTOS GAS',ly=>[Ci(0,0,1.8,ly),Tx(0,.7,'G',1.8,ly,'c',0,1)]);
sym('gval','Válvula de corte de gas','mm','RED GAS',ly=>[...Bow(ly),Ln(0,0,0,-2.6,ly),Ln(-1,-2.6,1,-2.6,ly)]);
sym('gmed','Medidor de gas','mm','RED GAS',ly=>[...Rc(-3,-2,6,4,ly,.3),Tx(0,.8,'MG',1.6,ly,'c',0,1)]);
sym('greg','Regulador de presión','mm','RED GAS',ly=>[...Pl([[0,-2.4],[2.4,1.8],[-2.4,1.8]],ly,.25),Tx(0,1.2,'R',1.4,ly,'c',0,1)]);
sym('grej','Rejilla de ventilación','mm','VENTILACION',ly=>[...Rc(-3,-1.2,6,2.4,ly),Ln(-1.5,-1.2,-1.5,1.2,ly,.15),Ln(0,-1.2,0,1.2,ly,.15),Ln(1.5,-1.2,1.5,1.2,ly,.15)]);
sym('gcoc','Cocina a gas','mm','PUNTOS GAS',ly=>[...Rc(-3.5,-3.5,7,7,ly),Ci(-1.6,-1.6,1,ly),Ci(1.6,-1.6,1,ly),Ci(-1.6,1.6,1,ly),Ci(1.6,1.6,1,ly)]);
sym('gter','Terma / calentador a gas','mm','PUNTOS GAS',ly=>[Ci(0,0,3,ly,0,.3),Tx(0,.7,'CG',1.8,ly,'c',0,1)]);
sym('glp','Tanque GLP','mm','RED GAS',(ly,L)=>[...El(0,0,6,3,ly,.3),Tx(0,5.5,L||'GLP',1.5,ly,'c',0,1)],{lbl:'GLP'});
// Telecomunicaciones y seguridad
const tri=(t,ly)=>[...Pl([[0,-2.2],[2.4,1.8],[-2.4,1.8]],ly,.25),Tx(0,1.2,t,1.2,ly,'c',0,1)];
sym('data','Salida de datos RJ45','mm','DATA',ly=>tri('D',ly));
sym('tel','Salida de teléfono','mm','DATA',ly=>tri('T',ly));
sym('tv','Salida de TV / cable','mm','DATA',ly=>tri('TV',ly));
sym('ap','Punto de acceso Wi-Fi','mm','DATA',ly=>[Ci(0,0,2,ly),Tx(0,.6,'AP',1.3,ly,'c',0,1),...Arc(0,0,3.2,-135,-45,ly,.15,6)]);
sym('rack','Gabinete de comunicaciones','mm','DATA',ly=>[...Rc(-4,-2,8,4,ly,.3),Tx(0,.7,'RACK',1.4,ly,'c',0,1)]);
sym('fo','Caja de fibra óptica','mm','DATA',ly=>[...Rc(-2.5,-2.5,5,5,ly),Tx(0,.7,'FO',1.6,ly,'c',0,1)]);
sym('cam','Cámara CCTV','mm','CCTV',ly=>[...Rc(-3,-1.3,4.2,2.6,ly,.3),...Pl([[1.2,-1],[3.4,-2],[3.4,2],[1.2,1]],ly,.25),Ln(-1.5,1.3,-1.5,2.8,ly)]);
sym('dvr','Grabador NVR / DVR','mm','CCTV',ly=>[...Rc(-4,-1.6,8,3.2,ly,.3),Tx(0,.6,'NVR',1.3,ly,'c',0,1)]);
sym('humo','Detector de humo','mm','INCENDIO',ly=>[Ci(0,0,2.2,ly,0,.3),Tx(0,.7,'DH',1.5,ly,'c',0,1)]);
sym('dtemp','Detector de temperatura','mm','INCENDIO',ly=>[Ci(0,0,2.2,ly,0,.3),Tx(0,.7,'DT',1.5,ly,'c',0,1)]);
sym('puls','Pulsador manual de alarma','mm','INCENDIO',ly=>[...Rc(-2,-2,4,4,ly,.3),Ci(0,0,1,ly,1)]);
sym('sir','Sirena con luz estroboscópica','mm','INCENDIO',ly=>[...Rc(-2.4,-2,4.8,4,ly,.3),Tx(0,.6,'S/E',1.2,ly,'c',0,1)]);
sym('panel','Panel de alarma','mm','ALARMA',ly=>[...Rc(-3.5,-2,7,4,ly,.3),Tx(0,.7,'PA',1.6,ly,'c',0,1)]);
sym('mov','Sensor de movimiento','mm','ALARMA',ly=>[Ci(0,0,1.2,ly,1),...Arc(0,0,2.4,-60,60,ly,.2,6),...Arc(0,0,3.6,-60,60,ly,.2,6)]);
sym('magn','Contacto magnético','mm','ALARMA',ly=>[...Rc(-2,-1,1.6,2,ly),...Rc(.4,-1,1.6,2,ly)]);
sym('acc','Lector de control de acceso','mm','ACCESOS',ly=>[...Rc(-2,-2.4,4,4.8,ly,.3),Tx(0,.6,'CA',1.3,ly,'c',0,1)]);
sym('icom','Intercomunicador','mm','ACCESOS',ly=>[...Rc(-2,-2.4,4,4.8,ly,.3),Tx(0,.6,'IC',1.3,ly,'c',0,1)]);
// Topografía
sym('vert','Vértice de lindero','mm','VERTICES',(ly,L)=>[...Pl([[0,-1.8],[1.6,1],[-1.6,1]],ly,.3),Ci(0,0,.4,ly,1),Tx(2.4,-2,L||'A',2.4,ly,'l',0,1)],{lbl:'A'});
sym('bm','BM (punto de control)','mm','VERTICES',(ly,L)=>[Ci(0,0,1.8,ly,0,.3),...X2(0,0,1.8,ly,.15),Tx(2.6,-1.6,L||'BM-1',1.8,ly,'l',0,1)],{lbl:'BM-1'});
sym('arbol','Árbol','mm','VEGETACION',ly=>[Ci(0,0,2.6,ly,0,.2),Ci(0,0,.5,ly,1)]);
sym('poste','Poste','mm','VERTICES',ly=>[Ci(0,0,1,ly,1),Ln(-1.8,0,1.8,0,ly,.15)]);
sym('cota','Cota de terreno','mm','CURVAS',(ly,L)=>[...X2(0,0,.8,ly,.2),Tx(1.4,-1,L||'100.00',1.6,ly)],{lbl:'100.00'});
// Obras civiles
const oct=ly=>{const p=[];for(let i=0;i<8;i++){const a=(i*45+22.5)*Math.PI/180;p.push([3*Math.cos(a),3*Math.sin(a)])}return Pl(p,ly,.3)};
sym('pare','Señal PARE','mm','SEÑALIZACION',ly=>[...oct(ly),Tx(0,.6,'PARE',1.2,ly,'c',0,1)]);
sym('prev','Señal preventiva','mm','SEÑALIZACION',ly=>[...Pl([[0,-3.2],[3.2,0],[0,3.2],[-3.2,0]],ly,.3),Tx(0,.6,'!',2,ly,'c',0,1)]);
sym('regl','Señal reglamentaria','mm','SEÑALIZACION',(ly,L)=>[Ci(0,0,3,ly,0,.3),Tx(0,.7,L||'40',1.8,ly,'c',0,1)],{lbl:'40'});
sym('flecha','Sentido de tránsito','mm','SEÑALIZACION',ly=>Arrow(-6,0,6,0,ly,.35,2));
sym('buzon','Buzón','mm','DRENAJE',(ly,L)=>[Ci(0,0,2.6,ly,0,.3),Ci(0,0,1.4,ly),Tx(3.4,-1.8,L||'Bz-1',1.6,ly,'l',0,1)],{lbl:'Bz-1'});
sym('sumpl','Sumidero pluvial','mm','DRENAJE',ly=>{const o=[...Rc(-3,-1.6,6,3.2,ly,.3)];for(const x of[-1.5,0,1.5])o.push(Ln(x,-1.6,x,1.6,ly,.15));return o});
sym('pluz','Poste de alumbrado','mm','SEÑALIZACION',ly=>[Ci(0,0,1,ly,1),Ln(0,0,3.6,-2,ly,.2),...X2(4.2,-2.3,.8,ly,.15)]);
sym('alc','Alcantarilla','mm','DRENAJE',ly=>[...Rc(-5,-1.5,10,3,ly,.3),Ln(-5,-1.5,-6.5,-3,ly),Ln(-5,1.5,-6.5,3,ly),Ln(5,-1.5,6.5,-3,ly),Ln(5,1.5,6.5,3,ly)]);
// Especiales: HVAC, evacuación, incendio
sym('dif','Difusor de inyección','mm','HVAC',ly=>[...Rc(-3,-3,6,6,ly,.3),...X2(0,0,3,ly,.15)]);
sym('ret','Rejilla de retorno','mm','HVAC',ly=>[...Rc(-3,-3,6,6,ly,.3),Ln(-3,3,3,-3,ly,.15),Tx(0,5.5,'R',1.4,ly,'c')]);
sym('split','Equipo split (evaporador)','mm','HVAC',ly=>[...Rc(-5,-1.6,10,3.2,ly,.3),Tx(0,.6,'SPLIT',1.3,ly,'c',0,1)]);
sym('cond','Unidad condensadora','mm','HVAC',ly=>[...Rc(-3.5,-3.5,7,7,ly,.3),Ci(0,0,2.4,ly),...X2(0,0,1.7,ly,.12)]);
sym('extr','Extractor de aire','mm','HVAC',ly=>[Ci(0,0,2.8,ly,0,.3),Ln(0,-2.6,0,2.6,ly,.2),Ln(-2.6,0,2.6,0,ly,.2)]);
sym('termo','Termostato','mm','HVAC',ly=>[Ci(0,0,1.6,ly),Tx(0,.6,'T',1.5,ly,'c',0,1)]);
sym('ext','Extintor','mm','SEGURIDAD',(ly,L)=>[Ci(0,0,2.4,ly,0,.35),Tx(0,.6,L||'PQS',1.2,ly,'c',0,1)],{lbl:'PQS'});
sym('sal','Salida','mm','SEGURIDAD',ly=>[...Rc(-5.5,-2,11,4,ly,.35),Tx(0,.8,'SALIDA',1.6,ly,'c',0,1)]);
sym('ruta','Ruta de evacuación','mm','SEGURIDAD',ly=>[...Pl([[-6,-1],[2,-1],[2,-2.6],[6,0],[2,2.6],[2,1],[-6,1]],ly,.3)]);
sym('zs','Zona segura en caso de sismo','mm','SEGURIDAD',ly=>[...Rc(-3,-3,6,6,ly,.35),Tx(0,.9,'S',2.4,ly,'c',0,1)]);
sym('bot','Botiquín','mm','SEGURIDAD',ly=>[...Rc(-3,-3,6,6,ly,.3),Ln(0,-2,0,2,ly,.5),Ln(-2,0,2,0,ly,.5)]);
sym('gci','Gabinete contra incendio','mm','INCENDIO',ly=>[...Rc(-3.5,-2.2,7,4.4,ly,.35),Tx(0,.6,'GCI',1.4,ly,'c',0,1)]);
sym('roc','Rociador (sprinkler)','mm','INCENDIO',ly=>[Ci(0,0,1.2,ly,0,.3),Ln(0,-2.4,0,-1.2,ly),Ln(0,1.2,0,2.4,ly),Ln(-2.4,0,-1.2,0,ly),Ln(1.2,0,2.4,0,ly)]);
sym('asc','Ascensor','cm','MOBILIARIO',ly=>[...Rc(0,0,160,160,ly,.3),...X2(80,80,80,ly,.12),...Rc(40,160,80,6,ly,.2)]);
sym('pisc','Piscina','cm','MOBILIARIO',(ly,L)=>[...Rc(0,0,800,400,ly,.35),...Rc(15,15,770,370,ly,.15),Tx(400,200,L||'PISCINA',2.4,'TEXTO','c',0,1)],{lbl:'PISCINA'});
// Montaje y estructuras temporales
sym('puntal','Puntal metálico','mm','PUNTALES',ly=>[Ci(0,0,1.4,ly,0,.3),...X2(0,0,1,ly,.15)]);
sym('torre','Torre de apuntalamiento 1.00 × 1.00','cm','PUNTALES',ly=>[...Rc(-50,-50,100,100,ly,.3),Ln(-50,-50,50,50,ly,.15),Ln(-50,50,50,-50,ly,.15),Ci(-50,-50,4,ly,1),Ci(50,-50,4,ly,1),Ci(50,50,4,ly,1),Ci(-50,50,4,ly,1)]);
sym('cuerpo','Cuerpo de andamio 2.07 × 0.73','cm','ESTRUCTURA',ly=>[...Rc(0,0,207,73,ly,.3),Ln(0,0,207,73,ly,.15),Ci(0,0,3,ly,1),Ci(207,0,3,ly,1),Ci(207,73,3,ly,1),Ci(0,73,3,ly,1)]);
sym('plat','Plataforma de trabajo','cm','PLATAFORMA',ly=>{const o=[...Rc(0,0,207,73,ly,.3)];for(let i=1;i<4;i++)o.push(Ln(0,i*73/4,207,i*73/4,ly,.12));return o});
sym('anc','Anclaje a estructura','mm','ANCLAJE',ly=>[Ci(0,0,1.2,ly,1),Ln(0,0,5,0,ly,.35),Ln(5,-1.5,5,1.5,ly,.35)]);
sym('panelenc','Panel de encofrado 1.20 × 0.60','cm','ENCOFRADO',ly=>[...Rc(0,0,120,60,ly,.3),Ln(60,0,60,60,ly,.15),Ln(0,30,120,30,ly,.15)]);
sym('barr','Baranda de protección perimetral','mm','PROTECCION',ly=>[Ln(-8,0,8,0,ly,.4),...[-8,-4,0,4,8].map(x=>Ci(x,0,.7,ly,1))]);

/* ---------- especialidades y catálogo ---------- */
const L=(n,c,a,leg,d)=>[n,c,a,leg,d];
const COM=['MARCO','#000',7],TXT=['TEXTO','#000',7],COT=['COTAS','#222',7],EJ=['EJES','#8a8a8a',8],BASE=['BASE ARQ','#a7aeb5',9];
const ESP=[
 {k:'arq',n:'Arquitectura',d:'Diseño de la vivienda',c:'A',den:50,col:'#2563eb',def:'MUROS',
  lay:[L('MUROS','#000',7),L('PUERTAS','#8a5a00',30),L('VENTANAS','#0e7490',4),L('MOBILIARIO','#6b7280',8),L('ESCALERAS','#000',7),L('PISOS','#9ca3af',9),EJ,COT,TXT,COM],
  sym:['muro','p70','p80','p90','p100','pdob','pcorr','v100','v150','v200','esc','wc','lav','duc','cama2','cama1','mesa4','sofa','coc','auto','etq','nivel','corte','norte'],
  pl:[['Plano de ubicación y localización','peri'],['Plano de distribución de ambientes','amb'],['Plano de plantas arquitectónicas','amb'],['Plano de elevaciones y fachadas'],['Plano de cortes y secciones'],['Plano de techos y azoteas'],['Plano de detalles arquitectónicos'],['Plano de puertas y ventanas','amb'],['Plano de acabados','amb'],['Plano de mobiliario','amb']]},
 {k:'est',n:'Estructuras',d:'Soporte y resistencia',c:'E',den:50,col:'#7c3aed',def:'COLUMNAS',
  lay:[EJ,L('COLUMNAS','#000',7),L('ZAPATAS','#7c3aed',6),L('VIGAS','#1f4fe0',5),L('LOSAS','#0e7490',4),L('ACERO','#c42a20',1),L('MUROS','#000',7),COT,TXT,COM],
  sym:['viga','muro','c25','c30','c2550','z120','z150','losa','eje','nivel','corte','norte'],
  pl:[['Plano de cimentación','grid','zap'],['Plano de zapatas','grid','zap'],['Plano de vigas','grid','vig'],['Plano de columnas','grid','col'],['Plano de losas aligeradas','grid','losa'],['Plano de losas macizas','grid','losam'],['Plano de escaleras estructurales'],['Plano de muros de contención'],['Plano de estructuras metálicas','grid','col'],['Plano de detalles de acero y armaduras']]},
 {k:'ele',n:'Instalaciones eléctricas',d:'Energía y cableado',c:'IE',den:50,col:'#d97706',def:'ALUMBRADO',base:1,
  lay:[BASE,L('ALUMBRADO','#d97706',30,'Circuito de alumbrado (por techo)'),L('TOMACORRIENTES','#c42a20',1,'Circuito de tomacorrientes (por piso)',1),L('CIRCUITOS','#1f4fe0',5,'Alimentador / circuito'),L('TABLEROS','#000',7),L('TIERRA','#159a3a',3,'Conductor de puesta a tierra',2),L('EMERGENCIA','#e0201a',1),COT,TXT,COM],
  sym:['luz','braq','fluo','spot','s1','s2','s3','tom','tomt','tome','cocel','timb','td','med','caja','pat','emer','norte'],
  pl:[['Plano de alumbrado'],['Plano de tomacorrientes'],['Plano de cableado eléctrico'],['Plano de tableros eléctricos'],['Plano de circuitos'],['Plano de puesta a tierra'],['Plano de acometida eléctrica'],['Plano de canalizaciones'],['Plano de instalaciones de emergencia']]},
 {k:'san',n:'Instalaciones sanitarias',d:'Agua y desagüe',c:'IS',den:50,col:'#0284c7',def:'AGUA FRIA',base:1,
  lay:[BASE,L('AGUA FRIA','#1f4fe0',5,'Tubería de agua fría'),L('AGUA CALIENTE','#c42a20',1,'Tubería de agua caliente',1),L('DESAGUE','#5b3b1a',34,'Tubería de desagüe'),L('VENTILACION','#159a3a',3,'Tubería de ventilación',1),L('PLUVIAL','#0e7490',4,'Drenaje pluvial',2),COT,TXT,COM],
  sym:['af','ac','valv','vchk','medag','grifo','terma','bomba','cist','sum','rr','cr','mont','vent','norte'],
  pl:[['Plano de agua fría'],['Plano de agua caliente'],['Plano de desagüe'],['Plano de ventilación sanitaria'],['Plano de drenaje pluvial'],['Plano de cisterna'],['Plano de tanque elevado'],['Plano de montantes sanitarias'],['Plano de redes de distribución']]},
 {k:'gas',n:'Instalaciones de gas',d:'Redes de gas',c:'IG',den:50,col:'#ca8a04',def:'RED GAS',base:1,
  lay:[BASE,L('RED GAS','#ca8a04',2,'Tubería de gas'),L('PUNTOS GAS','#000',7),L('VENTILACION','#159a3a',3,'Ducto de ventilación',1),COT,TXT,COM],
  sym:['gpto','gcoc','gter','gval','gmed','greg','glp','grej','norte'],
  pl:[['Plano de instalación de gas natural'],['Plano de redes de GLP'],['Plano de tuberías de gas'],['Plano de puntos de consumo'],['Plano de ventilación para instalaciones de gas']]},
 {k:'tel',n:'Telecomunicaciones y seguridad',d:'Internet y comunicaciones',c:'IT',den:50,col:'#0891b2',def:'DATA',base:1,
  lay:[BASE,L('DATA','#0891b2',4,'Cableado de red / datos'),L('CCTV','#7c3aed',6,'Cableado de CCTV',1),L('ALARMA','#d97706',30,'Cableado de alarma',1),L('INCENDIO','#e0201a',1,'Lazo de detección de incendios'),L('ACCESOS','#159a3a',3,'Cableado de control de accesos',1),COT,TXT,COM],
  sym:['data','tel','tv','ap','rack','fo','cam','dvr','humo','dtemp','puls','sir','panel','mov','magn','acc','icom','norte'],
  pl:[['Plano de internet y cableado de red'],['Plano de fibra óptica'],['Plano de telefonía'],['Plano de cámaras de seguridad CCTV'],['Plano de alarmas'],['Plano de detección de incendios'],['Plano de sensores'],['Plano de control de accesos'],['Plano de intercomunicadores']]},
 {k:'top',n:'Topografía y terreno',d:'Terreno y medidas',c:'T',den:500,col:'#15803d',def:'LINDEROS',
  lay:[L('LINDEROS','#c42a20',1,'Lindero del terreno'),L('VERTICES','#000',7),L('CURVAS','#a16207',42,'Curva de nivel'),L('VIAS','#6b7280',8,'Borde de vía'),L('VEGETACION','#15803d',3),EJ,COT,TXT,COM],
  sym:['vert','bm','cota','arbol','poste','norte'],
  pl:[['Plano topográfico','peri'],['Plano perimétrico','peri'],['Plano de lotización','peri'],['Plano catastral','peri'],['Plano de curvas de nivel'],['Plano de nivelación'],['Plano de movimiento de tierras'],['Plano de replanteo','grid','rep'],['Plano de ubicación de linderos','peri']]},
 {k:'civ',n:'Carreteras y obras civiles',d:'Carreteras e infraestructura',c:'OC',den:500,col:'#57534e',def:'EJE VIA',
  lay:[L('EJE VIA','#8a8a8a',8,'Eje de vía',2),L('BORDE','#000',7,'Borde de calzada / sardinel'),L('VEREDA','#6b7280',8,'Vereda'),L('SEÑALIZACION','#e0201a',1),L('DRENAJE','#1f4fe0',5,'Colector / alcantarillado',1),COT,TXT,COM],
  sym:['pare','prev','regl','flecha','pluz','buzon','sumpl','alc','arbol','norte'],
  pl:[['Plano de carreteras'],['Plano de pavimentación'],['Plano de veredas'],['Plano de sardineles'],['Plano de drenaje pluvial'],['Plano de puentes'],['Plano de alcantarillado'],['Plano de señalización vial'],['Plano de obras de saneamiento']]},
 {k:'esp',n:'Climatización y complementarios',d:'Climatización, paisajismo, piscinas y más',c:'ES',den:50,col:'#db2777',def:'HVAC',base:1,
  lay:[BASE,L('HVAC','#0891b2',4,'Ducto de aire'),L('MOBILIARIO','#6b7280',8),L('VEGETACION','#15803d',3),L('ALUMBRADO','#d97706',30,'Circuito de iluminación'),COT,TXT,COM],
  sym:['dif','ret','split','cond','extr','termo','spot','fluo','asc','pisc','arbol','norte'],
  pl:[['Planos de climatización y aire acondicionado (HVAC)'],['Planos de ventilación mecánica'],['Planos de aislamiento acústico'],['Planos de aislamiento térmico'],['Planos de iluminación especializada'],['Planos de paisajismo y jardinería'],['Planos de piscinas'],['Planos de ascensores'],['Planos de escaleras mecánicas'],['Planos de automatización domótica']]},
 {k:'seg',n:'Seguridad y evacuación',d:'Evacuación y protección',c:'SE',den:50,col:'#16a34a',def:'SEGURIDAD',base:1,
  lay:[BASE,L('SEGURIDAD','#159a3a',3,'Ruta de evacuación'),L('INCENDIO','#e0201a',1,'Red contra incendio'),L('EMERGENCIA','#e0201a',1),COT,TXT,COM],
  sym:['sal','ruta','zs','ext','bot','gci','roc','humo','puls','sir','emer','norte'],
  pl:[['Planos de evacuación y seguridad'],['Planos de protección contra incendios']]},
 {k:'mon',n:'Montaje y estructuras temporales',d:'Andamios y estructuras temporales',c:'M',den:50,col:'#d7261e',def:'ESTRUCTURA',
  lay:[L('ESTRUCTURA','#000',7),L('PUNTALES','#1f4fe0',5),L('PLATAFORMA','#d020c8',6),L('ANCLAJE','#e0201a',1),L('ENCOFRADO','#8a5a00',30),L('PROTECCION','#159a3a',3,'Protección perimetral'),EJ,COT,TXT,COM],
  sym:['cuerpo','plat','torre','puntal','anc','panelenc','barr','viga','eje','norte'],
  pl:[['Planos de montaje de andamios','andamio'],['Planos de torres de apuntalamiento'],['Planos de encofrados'],['Planos de cimbras'],['Planos de entibados'],['Planos de plataformas de trabajo','andamio'],['Planos de estructuras temporales'],['Planos de protección perimetral'],['Planos de montaje de estructuras metálicas','grid','col']]}
];
const espK=k=>ESP.find(e=>e.k===k);
const GEN_TXT={amb:'Se dibuja solo con tus ambientes',grid:'Se dibuja solo con tus ejes',peri:'Se dibuja solo con tus coordenadas',andamio:'Generador automático de andamio'};

/* herramientas de dos puntos: muro y viga */
const two=(k,n,ly,dash)=>({k,n,tool:1,ly,d:dash});
const TOOLS2={muro:two('muro','Muro (2 clics)','MUROS',0),viga:two('viga','Viga (2 clics)','VIGAS',0)};

/* ---------- rótulo, cuadro y leyenda ---------- */
const RT_KEY='planos-rt';
const rtGuardado=()=>{try{return JSON.parse(localStorage.getItem(RT_KEY)||'{}')||{}}catch(e){return{}}};
function rotulo(meta,den){
  const r=meta.rt||{},e=espK(meta.esp)||{n:''},ly='MARCO',t='TEXTO',o=[];
  o.push(...Rc(10,10,400,277,ly,.6));
  o.push(Ln(330,10,330,242,ly,.35),Ln(190,242,410,242,ly,.45),Ln(190,242,190,287,ly,.45),Ln(250,242,250,287,ly,.35),Ln(350,242,350,287,ly,.35));
  for(const y of[252,262,272])o.push(Ln(250,y,410,y,ly,.2));
  o.push(Ln(330,200,410,200,ly,.3));
  const lab=(x,y,s)=>o.push(Tx(x,y,s,1.05,t));
  lab(192,245.6,'PROFESIONAL RESPONSABLE');o.push(Ln(198,269,242,269,ly,.15));
  o.push(Tx(220,274.5,fit(r.profesional||'',1.6,56),1.6,t,'c',0,1),Tx(220,279.5,fit(r.registro||'',1.3,56),1.3,t,'c'));
  lab(192,284.8,'FIRMA Y SELLO');
  const row=(y,l,v,b)=>{lab(252,y+3.2,l);o.push(Tx(252,y+8.2,fit(v||'',1.8,96),1.8,t,'l',0,b?1:0))};
  row(242,'PROYECTO',r.proyecto,1);row(252,'PROPIETARIO',r.propietario);row(262,'UBICACIÓN',r.ubicacion);
  lab(252,275.4,'PLANO');o.push(Tx(252,281.2,fit(r.plano||meta.tipo||'',2.3,96),2.3,t,'l',0,1),Tx(252,285.6,fit('ESPECIALIDAD: '+e.n.toUpperCase(),1.2,96),1.2,t));
  const box=(y,l,v)=>{lab(352,y+3.2,l);o.push(Tx(380,y+8.4,v,2,t,'c',0,1))};
  box(242,'ESCALA','1/'+den);box(252,'FECHA',r.fecha||hoy());box(262,'REVISIÓN',r.rev||'0');
  lab(352,275.4,'LÁMINA');o.push(Tx(380,285,fit(r.lam||'L-01',6,56),6,t,'c',0,1));
  o.push(Tx(332,204.6,'NOTAS',1.6,t,'l',0,1));
  wrap(meta.notas||'',1.25,75).slice(0,11).forEach((l,i)=>o.push(Tx(332,209.4+i*2.9,l,1.25,t)));
  return o.map(p=>({...p,rt:1}));
}
function tabla(x,y,titulo,cols,rows,foot){ // cuadro en la columna derecha (mm)
  const o=[],ly='TEXTO',w=cols.reduce((a,c)=>a+c[1],0),rh=3.6;
  o.push(Tx(x+w/2,y+3,titulo,1.6,ly,'c',0,1));y+=4.5;
  const yt=y,nr=rows.length+1;
  o.push(...Rc(x,y,w,rh*nr,'MARCO',.25));
  for(let i=1;i<nr;i++)o.push(Ln(x,y+i*rh,x+w,y+i*rh,'MARCO',i===1?.25:.1));
  let cx=x;cols.forEach((c,j)=>{if(j)o.push(Ln(cx,yt,cx,yt+rh*nr,'MARCO',.12));o.push(Tx(cx+c[1]/2,yt+2.6,c[0],1.1,ly,'c',0,1));rows.forEach((r,i)=>o.push(Tx(cx+c[1]/2,yt+rh*(i+1)+2.6,fit(r[j],1.15,c[1]-1),1.15,ly,'c')));cx+=c[1]});
  y=yt+rh*nr+3.4;for(const f of foot||[]){o.push(Tx(x,y,f,1.4,ly,'l',0,1));y+=3}
  return o.map(p=>({...p,ct:1}));
}
function leyenda(E,meta){
  const e=espK(meta.esp);if(!e)return[];
  let y0=12;for(const p of E)if(p.ct){const b=bbox([p]);y0=Math.max(y0,b.y2+5)}
  const keys=[];for(const p of E)if(p.sk&&SY[p.sk]&&!keys.includes(p.sk))keys.push(p.sk);
  const used=new Set(E.filter(p=>!p.rt&&!p.lg&&!p.ct&&!p.sk).map(p=>p.ly));
  const lines=e.lay.filter(l=>l[3]&&used.has(l[0]));
  if(!keys.length&&!lines.length)return[];
  const o=[],ly='TEXTO';
  o.push(Tx(370,y0+3.4,'LEYENDA',1.9,ly,'c',0,1),Ln(330,y0+5.5,410,y0+5.5,'MARCO',.2));
  let y=y0+10.5;const lim=196;
  const items=[...lines.map(l=>({line:l})),...keys.map(k=>({k}))];
  let i=0;
  for(;i<items.length&&y<=lim;i++){
    const it=items[i];
    if(it.line){const[n,,,txt,d]=it.line;o.push(Ln(333,y-.6,343,y-.6,n,.35,d||0),Tx(346,y,fit(txt,1.4,62),1.4,ly));y+=5;continue}
    const s=SY[it.k];let ents=s.d(s.ly,s.lbl);const b=bbox(ents),sz=Math.max(b.x2-b.x1,b.y2-b.y1);
    const sc=s.u==='cm'||sz>8?Math.min(1,8/sz):1;
    ents=tf(ents.filter(p=>s.u!=='cm'||p.t!=='t'),338-(b.x1+b.x2)/2*sc,y-1-(b.y1+b.y2)/2*sc,0,sc);
    o.push(...ents,Tx(346,y,fit(s.n,1.4,62),1.4,ly));y+=Math.max(6,(b.y2-b.y1)*sc+2.5);
  }
  if(i<items.length)o.push(Tx(332,lim+2.5,'… y '+(items.length-i)+' símbolos más',1.2,ly));
  return o.map(p=>({...p,lg:1,sk:undefined}));
}

/* ---------- utilidades de los generadores ---------- */
const DENS=[20,25,50,75,100,125,150,200,250,300,500,750,1000,1250,1500,2000,2500,5000,10000];
const DA={x1:18,y1:18,x2:322,y2:236};
const pickDen=(wcm,hcm,mx=34,my=34)=>DENS.find(d=>wcm*10/d<=DA.x2-DA.x1-mx&&hcm*10/d<=DA.y2-DA.y1-my)||10000;
const num=s=>{const v=parseFloat(String(s).replace(',','.'));return isFinite(v)?v:NaN};
const lista=s=>String(s||'').replace(/(\d),(\d{1,3})(?!\d)/g,'$1.$2').split(/[,;\s]+/).flatMap(t=>{const m=t.match(/^(\d+(?:\.\d+)?)(?:[x*](\d+))?$/i);if(!m)return[];return Array(m[2]?Math.min(+m[2],30):1).fill(+m[1])}).filter(v=>v>0);
const dims=s=>{const m=String(s||'').replace(',','.').match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);if(m)return[+m[1],+m[2]];const v=num(s);return v>0?[v,v]:[0,0]};
// cota en la hoja; len = valor real (m)
function cota(a,b,off,len,ly='COTAS'){
  const o=[],hor=Math.abs(b.y-a.y)<1e-6;
  if(hor){const y=a.y+off,s=Math.sign(off)||-1;o.push(Ln(a.x,a.y+s*1,a.x,y+s*1.2,ly,.1),Ln(b.x,b.y+s*1,b.x,y+s*1.2,ly,.1),Ln(a.x,y,b.x,y,ly,.13));for(const x of[a.x,b.x])o.push(Ln(x-.8,y+.8,x+.8,y-.8,ly,.25));o.push(Tx((a.x+b.x)/2,y-.9,m2(len),1.6,ly,'c'))}
  else{const x=a.x+off,s=Math.sign(off)||-1;o.push(Ln(a.x+s*1,a.y,x+s*1.2,a.y,ly,.1),Ln(b.x+s*1,b.y,x+s*1.2,b.y,ly,.1),Ln(x,a.y,x,b.y,ly,.13));for(const y of[a.y,b.y])o.push(Ln(x-.8,y+.8,x+.8,y-.8,ly,.25));o.push(Tx(x-.9,(a.y+b.y)/2,m2(len),1.6,ly,'c',90))}
  return o;
}
const titulo=(x,y,s,den)=>[Tx(x,y,s,2.6,'TEXTO','c',0,1),Ln(x-s.length*1.1,y+1.2,x+s.length*1.1,y+1.2,'TEXTO',.35),Tx(x,y+4.6,'ESC. 1/'+den,1.6,'TEXTO','c')];

/* ---------- generador: planta por ambientes ---------- */
function parseAmb(txt){
  const rows=[];
  for(const raw of String(txt||'').split('\n')){
    const line=raw.replace(/(\d),(\d{1,2})(?!\d)/g,'$1.$2').trim();if(!line)continue;
    const m=line.match(/^(\d+(?:\.\d+)?)\s*[:|]\s*(.+)$/);if(!m)continue;
    const rooms=m[2].split(/[,;]/).map(s=>s.trim()).map(s=>{const q=s.match(/^(.*?)\s+(\d+(?:\.\d+)?)$/);return q?{n:q[1].trim()||'Ambiente',w:+q[2]}:null}).filter(r=>r&&r.w>0);
    if(rooms.length)rows.push({h:+m[1],rooms});
  }
  return rows.slice(0,8);
}
function genAmb(f,base){
  const rows=parseAmb(f.amb);if(!rows.length)throw new Error('Escribe al menos una fila de ambientes, por ejemplo: 4.00: Sala 5.00, Cocina 3.00');
  const t=Math.max(5,Math.min(60,num(f.muro)||15));
  const W=Math.max(...rows.map(r=>r.rooms.reduce((a,b)=>a+b.w,0)))*100,H=rows.reduce((a,r)=>a+r.h,0)*100;
  const den=base?pickDen(W+t,H+t,24,24):pickDen(W+t,H+t,40,44);const k=10/den;
  const ox=DA.x1+(base?6:26)+((DA.x2-DA.x1-(base?6:26))-W*k)/2,oy=DA.y1+(base?8:22)+Math.max(0,((DA.y2-DA.y1-(base?8:40))-H*k)/2);
  const P=(x,y)=>({x:ox+x*k,y:oy+y*k});
  const lyW=base?'BASE ARQ':'MUROS',lyT=base?'BASE ARQ':'TEXTO',o=[];
  let y=0;const outline=[[0,0]];const widths=[];
  rows.forEach((r,ri)=>{
    let x=0;const hh=r.h*100;
    for(const rm of r.rooms){
      const w=rm.w*100,a=P(x+t/2,y+t/2);
      o.push(...Rc(a.x,a.y,(w-t)*k,(hh-t)*k,lyW,base?.2:.35));
      const c=P(x+w/2,y+hh/2);
      o.push(Tx(c.x,c.y,rm.n.toUpperCase(),base?1.6:2.1,lyT,'c',0,1));
      if(!base)o.push(Tx(c.x,c.y+3.4,'A = '+m2(rm.w*r.h)+' m²',1.5,'TEXTO','c'));
      x+=w;
    }
    widths.push(x);outline.push([x,y],[x,y+hh]);y+=hh;
  });
  outline.push([0,y]);
  // contorno exterior desplazado medio muro hacia afuera
  const pts=outline.filter((p,i,a)=>i===0||p[0]!==a[i-1][0]||p[1]!==a[i-1][1]);
  const clean=pts.filter((p,i)=>{const a=pts[(i-1+pts.length)%pts.length],b=pts[(i+1)%pts.length];return !((a[0]===p[0]&&p[0]===b[0])||(a[1]===p[1]&&p[1]===b[1]))});
  const n=(a,b)=>{const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);return[dy,-dx]};
  const off=clean.map((p,i)=>{const a=clean[(i-1+clean.length)%clean.length],b=clean[(i+1)%clean.length],n1=n(a,p),n2=n(p,b);return[p[0]+(n1[0]+n2[0])*t/2,p[1]+(n1[1]+n2[1])*t/2]});
  o.push(...Pl(off.map(([x,y])=>{const q=P(x,y);return[q.x,q.y]}),lyW,base?.3:.5));
  if(!base){
    let x=0;const top=P(0,-t/2).y;
    for(const rm of rows[0].rooms){o.push(...cota(P(x,0),P(x+rm.w*100,0),-(t/2*k)-6,rm.w));x+=rm.w*100}
    o.push(...cota(P(0,0),P(widths[0],0),-(t/2*k)-12,widths[0]/100));
    let yy=0;for(const r of rows){o.push(...cota(P(0,yy),P(0,yy+r.h*100),-(t/2*k)-6,r.h));yy+=r.h*100}
    o.push(...cota(P(0,0),P(0,H),-(t/2*k)-12,H/100));
    const area=rows.reduce((a,r)=>a+r.rooms.reduce((b,rm)=>b+rm.w*r.h,0),0);
    const bot=P(W/2,H+t/2).y;
    o.push(...titulo(P(W/2,0).x,Math.min(bot+9,232),'PLANTA DE DISTRIBUCIÓN',den));
    void top;return{ents:o,den,area,cuadro:tabla(332,12,'CUADRO DE ÁREAS',[['AMBIENTE',46],['ÁREA (m²)',30]],rows.flatMap(r=>r.rooms.map(rm=>[rm.n,m2(rm.w*r.h)])).slice(0,24),['ÁREA TECHADA: '+m2((W+t)*(H+t)/1e4)+' m²','ÁREA ÚTIL: '+m2(area)+' m²'])};
  }
  return{ents:o,den};
}

/* ---------- generador: grilla estructural ---------- */
function genGrid(f,modo){
  const sx=lista(f.ejx).slice(0,14),sy=lista(f.ejy).slice(0,10);
  if(!sx.length||!sy.length)throw new Error('Escribe las distancias entre ejes en metros, por ejemplo 4.00, 4.50');
  const xs=[0],ys=[0];for(const v of sx)xs.push(xs.at(-1)+v*100);for(const v of sy)ys.push(ys.at(-1)+v*100);
  const W=xs.at(-1),H=ys.at(-1);
  const [cb,ch]=dims(f.col),[zb,zh]=dims(f.zap),vb=num(f.viga)||0;
  const conZ=modo==='zap'&&zb>0,conV=(modo==='vig'||modo==='losa'||modo==='losam')&&vb>0,conC=modo!=='rep';
  const marg=conZ?Math.max(zb,zh)/2:Math.max(cb,ch)/2;
  const den=pickDen(W+2*marg,H+2*marg,52,52),k=10/den;
  const ox=DA.x1+34+((DA.x2-DA.x1-40)-W*k)/2*.5,oy=DA.y1+32;
  const P=(x,y)=>({x:ox+x*k,y:oy+y*k}),o=[];
  const ext=marg*k+8;
  xs.forEach((x,i)=>{const a=P(x,0),b=P(x,H);o.push(Ln(a.x,a.y-ext,b.x,b.y+ext*.5,'EJES',.15,2),Ci(a.x,a.y-ext-4,4,'EJES',0,.3),Tx(a.x,a.y-ext-2.9,String(i+1),3,'EJES','c',0,1))});
  ys.forEach((y,j)=>{const a=P(0,y),b=P(W,y);o.push(Ln(a.x-ext,a.y,b.x+ext*.5,b.y,'EJES',.15,2),Ci(a.x-ext-4,a.y,4,'EJES',0,.3),Tx(a.x-ext-4,a.y+1.1,String.fromCharCode(65+j),3,'EJES','c',0,1))});
  for(let i=0;i+1<xs.length;i++)o.push(...cota(P(xs[i],0),P(xs[i+1],0),-(ext+12),(xs[i+1]-xs[i])/100));
  if(xs.length>2)o.push(...cota(P(0,0),P(W,0),-(ext+17),W/100));
  for(let j=0;j+1<ys.length;j++)o.push(...cota(P(0,ys[j]),P(0,ys[j+1]),-(ext+12),(ys[j+1]-ys[j])/100));
  if(ys.length>2)o.push(...cota(P(0,0),P(0,H),-(ext+17),H/100));
  let nc=0;
  for(const x of xs)for(const y of ys){
    const c=P(x,y);
    if(conZ)o.push(...Rc(c.x-zb/2*k,c.y-zh/2*k,zb*k,zh*k,'ZAPATAS',.25,1));
    if(conC){o.push(...Rc(c.x-cb/2*k,c.y-ch/2*k,cb*k,ch*k,'COLUMNAS',.35),Ln(c.x-cb/2*k,c.y-ch/2*k,c.x+cb/2*k,c.y+ch/2*k,'COLUMNAS',.12),Ln(c.x-cb/2*k,c.y+ch/2*k,c.x+cb/2*k,c.y-ch/2*k,'COLUMNAS',.12));nc++}
    if(modo==='rep')o.push(...X2(c.x,c.y,1.6,'EJES',.25),Ci(c.x,c.y,.6,'EJES',1));
  }
  if(conZ){const c=P(xs[0],ys[0]);o.push(Tx(c.x+zb/2*k+1,c.y-zh/2*k-1,'Z-1',1.8,'ZAPATAS','l',0,1))}
  if(conV){
    ys.forEach((y,j)=>{for(let i=0;i+1<xs.length;i++){const a=P(xs[i]+cb/2,y),b=P(xs[i+1]-cb/2,y);o.push(Ln(a.x,a.y-vb/2*k,b.x,b.y-vb/2*k,'VIGAS',.25),Ln(a.x,a.y+vb/2*k,b.x,b.y+vb/2*k,'VIGAS',.25))}
      const m=P((xs[0]+xs[1])/2,y);o.push(Tx(m.x,m.y-vb/2*k-1.2,'VP-'+(101+j)+' ('+m2(vb/100)+'x'+m2(num(f.vigah)/100||.5)+')',1.5,'VIGAS','c',0,1))});
    xs.forEach((x,i)=>{for(let j=0;j+1<ys.length;j++){const a=P(x,ys[j]+ch/2),b=P(x,ys[j+1]-ch/2);o.push(Ln(a.x-vb/2*k,a.y,b.x-vb/2*k,b.y,'VIGAS',.25),Ln(a.x+vb/2*k,a.y,b.x+vb/2*k,b.y,'VIGAS',.25))}
      const m=P(x,(ys[0]+ys[1])/2);o.push(Tx(m.x-vb/2*k-1.2,m.y,'VS-'+(101+i),1.5,'VIGAS','c',90,1))});
  }
  if(modo==='losa'||modo==='losam'){
    const hL=num(f.losah)||20;
    for(let i=0;i+1<xs.length;i++)for(let j=0;j+1<ys.length;j++){
      const a=P(xs[i],ys[j]),b=P(xs[i+1],ys[j+1]),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,w=(b.x-a.x)*.32,h=(b.y-a.y)*.32,horiz=(xs[i+1]-xs[i])<=(ys[j+1]-ys[j]);
      if(modo==='losa'){if(horiz)o.push(...Arrow(cx-w,cy,cx+w,cy,'LOSAS',.3,1.6,1));else o.push(...Arrow(cx,cy-h,cx,cy+h,'LOSAS',.3,1.6,1))}
      else o.push(...X2(cx,cy,Math.min(w,h)*.5,'LOSAS',.15));
      o.push(Tx(cx,cy+(modo==='losa'&&!horiz?0:-1.6)+(modo==='losa'&&!horiz?-h-1.2:0),(modo==='losa'?'ALIG. ':'MACIZA ')+'h='+m2(hL/100),1.5,'LOSAS','c'));
    }
  }
  const nom={zap:'PLANO DE CIMENTACIÓN',col:'PLANO DE COLUMNAS',vig:'PLANO DE VIGAS',losa:'LOSA ALIGERADA',losam:'LOSA MACIZA',rep:'PLANO DE REPLANTEO'}[modo]||'PLANTA ESTRUCTURAL';
  o.push(...titulo(P(W/2,0).x,Math.min(P(0,H).y+ext*.5+9,232),nom,den));
  const filas=[];
  if(conZ)filas.push(['Z-1',m2(zb/100)+' x '+m2(zh/100),String(xs.length*ys.length)]);
  if(conC)filas.push(['C-1',m2(cb/100)+' x '+m2(ch/100),String(nc)]);
  if(conV)filas.push(['VP / VS',m2(vb/100)+' x '+m2((num(f.vigah)||50)/100),String(ys.length*(xs.length-1)+xs.length*(ys.length-1))]);
  const cuadro=filas.length?tabla(332,12,'CUADRO DE ELEMENTOS',[['TIPO',18],['SECCIÓN (m)',36],['CANT.',22]],filas):[];
  return{ents:o,den,cuadro};
}

/* ---------- generador: perimétrico ---------- */
function parsePeri(txt){
  const v=[];let auto=0;
  for(const raw of String(txt||'').split('\n')){
    const m=raw.trim().match(/^([A-Za-z][\w-]*)?\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if(!m)continue;v.push({n:m[1]||String.fromCharCode(65+auto),x:+m[2],y:+m[3]});auto++;
  }
  return v.slice(0,40);
}
const dms=a=>{let d=Math.floor(a),mm=Math.floor((a-d)*60),s=Math.round(((a-d)*60-mm)*60);if(s===60){s=0;mm++}if(mm===60){mm=0;d++}return d+'°'+String(mm).padStart(2,'0')+"'"+String(s).padStart(2,'0')+'"'};
function genPeri(f){
  const V=parsePeri(f.peri);if(V.length<3)throw new Error('Escribe al menos 3 vértices, uno por línea: A 280450.20, 8665320.50');
  const xs=V.map(p=>p.x),ys=V.map(p=>p.y),x0=Math.min(...xs),y1=Math.max(...ys);
  const Wm=Math.max(...xs)-x0,Hm=y1-Math.min(...ys);
  const den=pickDen(Wm*100,Hm*100,44,44),k=10/den;
  const ox=DA.x1+22+((DA.x2-DA.x1-44)-Wm*100*k)/2,oy=DA.y1+22+((DA.y2-DA.y1-50)-Hm*100*k)/2;
  const P=p=>[ox+(p.x-x0)*100*k,oy+(y1-p.y)*100*k];
  const pts=V.map(P),o=[...Pl(pts,'LINDEROS',.55)];
  let A=0;for(let i=0;i<V.length;i++){const a=V[i],b=V[(i+1)%V.length];A+=a.x*b.y-b.x*a.y}A/=2;
  const sg=Math.sign(A)||1,cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cy=pts.reduce((s,p)=>s+p[1],0)/pts.length;
  let per=0;const filas=[];
  V.forEach((p,i)=>{
    const q=V[(i+1)%V.length],pr=V[(i-1+V.length)%V.length],d=Math.hypot(q.x-p.x,q.y-p.y);per+=d;
    const a1=Math.atan2(pr.y-p.y,pr.x-p.x),a2=Math.atan2(q.y-p.y,q.x-p.x);let ang=((a1-a2)*180/Math.PI%360+360)%360;if(sg<0)ang=360-ang;
    const [px,py]=pts[i],[qx,qy]=pts[(i+1)%V.length];
    const ux=px-cx,uy=py-cy,ul=Math.hypot(ux,uy)||1;
    o.push(Ci(px,py,.7,'VERTICES',1),Tx(px+ux/ul*4,py+uy/ul*4+1,p.n,2.4,'VERTICES','c',0,1));
    let rot=-Math.atan2(qy-py,qx-px)*180/Math.PI;if(rot>90)rot-=180;if(rot<-90)rot+=180;
    const mx=(px+qx)/2,my=(py+qy)/2,nx=-(qy-py),ny=qx-px,nl=Math.hypot(nx,ny)||1,s=((mx-cx)*nx+(my-cy)*ny)>0?1:-1;
    o.push(Tx(mx+nx/nl*s*2.6,my+ny/nl*s*2.6+.6,m2(d)+' m',1.7,'COTAS','c',rot));
    filas.push([p.n,p.n+'-'+q.n,m2(d),dms(ang),m2(p.x),m2(p.y)]);
  });
  const area=Math.abs(A);
  o.push(Tx(cx,cy,'ÁREA = '+m2(area)+' m²',2.4,'TEXTO','c',0,1),Tx(cx,cy+4,'PERÍMETRO = '+m2(per)+' m',1.8,'TEXTO','c'));
  o.push(...tf(SY.norte.d('TEXTO'),DA.x2-12,DA.y1+12));
  o.push(...titulo((DA.x1+DA.x2)/2,232,'PLANO PERIMÉTRICO',den));
  const cuadro=tabla(332,12,'CUADRO DE DATOS TÉCNICOS',[['VÉRT.',9],['LADO',11],['DIST.',11],['ÁNGULO',15],['ESTE (X)',15],['NORTE (Y)',15]],filas,['ÁREA: '+m2(area)+' m² ('+(area/1e4).toFixed(4)+' ha)','PERÍMETRO: '+m2(per)+' m']);
  return{ents:o,den,cuadro};
}

/* ---------- estilos ---------- */
const css=document.createElement('style');
css.textContent=`
.cx-ov{position:fixed;inset:0;background:rgba(15,18,22,.55);display:grid;place-items:center;z-index:200;padding:16px}
.cx-md{background:#fff;border-radius:14px;width:min(1040px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.35);overflow:hidden}
.cx-hd{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--ln,#dde1e5)}
.cx-hd h2{margin:0;font-size:19px;flex:1}
.cx-hd input{max-width:280px}
.cx-x{border:0;background:none;font-size:26px;line-height:1;cursor:pointer;color:var(--mut,#5f6971);padding:0 4px}
.cx-bd{display:grid;grid-template-columns:minmax(0,250px) minmax(0,1fr);min-height:0;flex:1}
@media(max-width:760px){.cx-bd{grid-template-columns:minmax(0,1fr)}.cx-nav{display:flex;overflow:auto;border-right:0!important;border-bottom:1px solid var(--ln,#dde1e5)}.cx-nav button{white-space:nowrap}.cx-hd input{max-width:150px}}
.cx-nav{border-right:1px solid var(--ln,#dde1e5);overflow:auto;padding:8px;background:var(--sub,#f6f7f8)}
.cx-nav button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:none;padding:9px 10px;border-radius:8px;cursor:pointer;font:inherit;font-size:13.5px;font-weight:600;color:var(--ink,#16191d)}
.cx-nav button:hover{background:#eceef0}
.cx-nav button[aria-current=true]{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.cx-nav i{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;color:#fff;font-style:normal;font-size:10.5px;font-weight:800;flex:none}
.cx-nav small{display:block;font-weight:400;color:var(--mut,#5f6971);font-size:11.5px}
.cx-main{overflow:auto;padding:18px 20px}
.cx-main h3{margin:0 0 2px;font-size:17px}
.cx-main>p{margin:0 0 14px;color:var(--mut,#5f6971);font-size:13px}
.cx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.cx-card{text-align:left;border:1px solid var(--ln,#dde1e5);background:#fff;border-radius:10px;padding:12px 14px;cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:6px;min-height:76px;transition:border-color .15s,box-shadow .15s}
.cx-card:hover{border-color:var(--acc,#d7261e);box-shadow:0 6px 18px rgba(0,0,0,.07)}
.cx-card b{font-size:13.5px;line-height:1.3}
.cx-card span{font-size:11.5px;color:var(--mut,#5f6971)}
.cx-tag{align-self:flex-start;font-size:10.5px!important;font-weight:700;padding:2px 8px;border-radius:999px;background:#e6f5ec;color:#1d8a47!important}
.cx-tag.lib{background:#eef1f5;color:#5f6971!important}
.cx-sec{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mut,#5f6971);margin:16px 0 8px}
.cx-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 14px}
.cx-form .full{grid-column:1/-1}
@media(max-width:600px){.cx-form{grid-template-columns:minmax(0,1fr)}}
.cx-md textarea{height:auto;min-height:96px;padding:8px 10px;font:13px/1.5 ui-monospace,Consolas,monospace;resize:vertical}
.cx-ft{display:flex;gap:10px;justify-content:flex-end;align-items:center;padding:14px 20px;border-top:1px solid var(--ln,#dde1e5);background:var(--sub,#f6f7f8)}
.cx-ft .cx-err{flex:1;color:var(--bad,#c42a20);font-size:13px;font-weight:600}
.cx-chk{display:flex;gap:8px;align-items:center;font-size:13px;margin-top:12px;color:var(--ink,#16191d);font-weight:600}
.cx-chk input{width:auto;height:auto}
.cx-back{border:0;background:none;color:var(--acc,#d7261e);font:inherit;font-weight:700;cursor:pointer;padding:0;margin-bottom:8px}
.mt-tot{border-radius:10px;padding:12px;background:linear-gradient(135deg,#1b1f24,#2a2f36);color:#fff;margin:4px 0 10px}
.mt-tot small{display:block;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#c9ced3;font-weight:700}
.mt-tot b{display:block;font-size:24px;line-height:1.15;margin:2px 0;color:#fff}.mt-tot span{font-size:11.5px;color:#c9ced3}
.mt-it{border-bottom:1px solid var(--ln,#dde1e5);padding:8px 0}.mt-it>b{display:block;font-size:12.5px}
.mt-ln{display:flex;align-items:center;gap:5px;font-size:12px;margin-top:3px;flex-wrap:wrap}.mt-par{margin-left:auto;font-weight:700}
.mt-pu{display:inline-flex;align-items:center;gap:3px;color:var(--mut,#5f6971)}.mt-pu input{width:64px!important;height:26px!important;padding:0 5px!important;font-size:12px!important}
.mt-it small{display:block;color:var(--mut,#5f6971);font-size:10.5px;margin-top:2px;line-height:1.3}
.mt-ck{display:flex!important;gap:8px;align-items:center;font-size:12.5px;margin-top:8px}.mt-ck input{width:auto!important;height:auto!important}
.mt-dt{margin-top:10px;font-size:12.5px}.mt-dt summary{cursor:pointer;font-weight:600}
.mt-xl{width:100%;margin-top:12px;background:#e0201a!important;border-color:#e0201a!important;color:#fff}.mt-xl small{color:#ffd9d6}
.cx-cur{border:1px solid var(--ln,#dde1e5);border-radius:10px;padding:10px 12px;margin:12px 0 4px;background:var(--sub,#f6f7f8)}
.cx-cur small{display:block;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mut,#5f6971)}
.cx-cur b{display:block;font-size:13.5px;margin:2px 0 8px;line-height:1.3}
.cx-cur .bb{display:flex;flex-wrap:wrap;gap:6px}
.cx-sym{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;max-height:300px;overflow:auto;padding:1px}
@media(max-width:900px){.cx-sym{grid-template-columns:repeat(auto-fill,minmax(76px,1fr))}}
.cx-sym button{border:1px solid var(--ln2,#c9cfd5);background:#fff;border-radius:7px;padding:4px 3px 5px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:10px;line-height:1.15;color:var(--ink,#16191d);min-height:62px}
.cx-sym button:hover{background:var(--sub,#f6f7f8)}
.cx-sym button[aria-pressed=true]{border-color:var(--acc,#d7261e);box-shadow:0 0 0 2px var(--accs,#fdeceb)}
.cx-sym svg{width:44px;height:30px}
.cx-sym .tl2{font-weight:700}
`;
document.head.append(css);

/* ---------- modal ---------- */
function modal(html){
  const ov=document.createElement('div');ov.className='cx-ov';ov.innerHTML=`<div class="cx-md" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(ov);
  const close=()=>{ov.remove();document.removeEventListener('keydown',k)};
  const k=e=>{if(e.key==='Escape')close()};document.addEventListener('keydown',k);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  return{el:ov.firstElementChild,close};
}
const svgPrev=(ents,w=44,h=30)=>{const b=bbox(ents),pw=b.x2-b.x1||1,ph=b.y2-b.y1||1,pad=Math.max(pw,ph)*.08;
  const body=ents.map(e=>e.t==='l'?`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="currentColor" stroke-width="${Math.max(pw,ph)/40}"${e.d?` stroke-dasharray="${Math.max(pw,ph)/18}"`:''}/>`:e.t==='c'?`<circle cx="${e.x}" cy="${e.y}" r="${e.r}" stroke="currentColor" stroke-width="${Math.max(pw,ph)/40}" fill="${e.f?'currentColor':'none'}"/>`:`<text x="${e.x}" y="${e.y}" font-size="${e.h*1.4}" text-anchor="${e.a==='c'?'middle':e.a==='r'?'end':'start'}" font-weight="${e.b?700:400}" fill="currentColor" font-family="Arial">${esc(e.s)}</text>`).join('');
  return `<svg viewBox="${b.x1-pad} ${b.y1-pad} ${pw+2*pad} ${ph+2*pad}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`};

/* ---------- catálogo ---------- */
const TOTAL=ESP.reduce((a,e)=>a+e.pl.length,0);
function abrirCatalogo(ini){
  const m=modal(`<div class="cx-hd"><h2>Nuevo plano</h2><input id="cxQ" type="search" placeholder="Buscar entre ${TOTAL} tipos de plano…" aria-label="Buscar tipo de plano"><button class="cx-x" aria-label="Cerrar">×</button></div>
    <div class="cx-bd"><nav class="cx-nav" id="cxN"></nav><div class="cx-main" id="cxM"></div></div>`);
  const q=s=>m.el.querySelector(s);q('.cx-x').onclick=m.close;
  let cur=ini||(X.meta&&X.meta.esp)||'arq';
  q('#cxN').innerHTML=ESP.map(e=>`<button data-e="${e.k}"><i style="background:${e.col}">${e.c}</i><span>${e.n}<small>${e.pl.length} planos</small></span></button>`).join('');
  const card=(e,p)=>`<button class="cx-card" data-e="${e.k}" data-p="${esc(p[0])}"><span class="cx-tag${p[1]?'':' lib'}">${p[1]?'Automático':'Con símbolos y rótulo'}</span><b>${esc(p[0])}</b><span>${p[1]?GEN_TXT[p[1]]:e.n}</span></button>`;
  const lista_=()=>{
    const t=q('#cxQ').value.trim().toLowerCase();
    for(const b of q('#cxN').querySelectorAll('button'))b.setAttribute('aria-current',!t&&b.dataset.e===cur);
    if(t){const hits=ESP.flatMap(e=>e.pl.filter(p=>(p[0]+' '+e.n).toLowerCase().includes(t)).map(p=>card(e,p)));q('#cxM').innerHTML=`<h3>Resultados</h3><p>${hits.length} tipos de plano</p><div class="cx-grid">${hits.join('')||'<p>No encontré ese plano. Prueba con otra palabra.</p>'}</div>`;return}
    const e=espK(cur);q('#cxM').innerHTML=`<h3>${e.n}</h3><p>${e.d}. Cada plano trae su rótulo, capas, símbolos y leyenda automática.</p><div class="cx-grid">${e.pl.map(p=>card(e,p)).join('')}</div>`;
  };
  q('#cxN').onclick=ev=>{const b=ev.target.closest('[data-e]');if(!b)return;cur=b.dataset.e;q('#cxQ').value='';lista_()};
  q('#cxQ').oninput=lista_;
  q('#cxM').onclick=ev=>{const b=ev.target.closest('.cx-card');if(!b)return;const e=espK(b.dataset.e),p=e.pl.find(x=>x[0]===b.dataset.p);
    if(p[1]==='andamio'){m.close();X.andamio(true);return}
    paso2(m,e,p,()=>{lista_()})};
  lista_();setTimeout(()=>q('#cxQ').focus(),30);
}
const EJ_AMB='4.00: Sala-comedor 5.00, Cocina 3.00\n1.80: Baño 1.80, Lavandería 2.00, Pasadizo 4.20\n3.40: Dormitorio principal 4.00, Dormitorio 2 4.00';
const EJ_PERI='A 280450.20, 8665320.50\nB 280472.80, 8665322.10\nC 280474.30, 8665290.40\nD 280451.60, 8665288.90';
const NOTAS={
 arq:'1. Cotas en metros salvo indicación.\n2. Verificar medidas en obra antes de ejecutar.\n3. Niveles referidos al NPT ±0.00.',
 est:"1. Concreto f'c = 210 kg/cm² en zapatas, columnas, vigas y losas.\n2. Acero corrugado fy = 4200 kg/cm².\n3. Recubrimientos: zapatas 7.5 cm, columnas y vigas 4 cm, losas 2 cm.\n4. Capacidad portante: según estudio de mecánica de suelos.",
 ele:'1. Conductores de cobre tipo LSOH, sección según cuadro de cargas.\n2. Tubería PVC-SAP empotrada.\n3. Instalaciones según el Código Nacional de Electricidad.\n4. Resistencia del pozo a tierra: 25 ohm como máximo.',
 san:'1. Tuberías de agua PVC clase 10; desagüe PVC-SAL.\n2. Pendiente mínima de desagüe 1%.\n3. Probar a presión antes de tapar.\n4. Según Norma IS.010 del RNE.',
 gas:'1. Instalación a cargo de instalador registrado.\n2. Prueba de hermeticidad antes de la puesta en servicio.\n3. Ventilación permanente en ambientes con artefactos a gas.',
 tel:'1. Cableado estructurado categoría 6.\n2. Canalización independiente de la red eléctrica.\n3. Detectores y alarmas según NFPA 72.',
 top:'1. Coordenadas UTM, datum WGS-84, zona 18 S.\n2. Distancias horizontales en metros.\n3. Área y perímetro calculados de las coordenadas.',
 civ:'1. Cotas y progresivas en metros.\n2. Señalización según el Manual de Dispositivos de Control del Tránsito.\n3. Verificar interferencias antes de excavar.',
 esp:'1. Equipos según especificaciones del fabricante.\n2. Verificar ubicación y medidas en obra.',
 seg:'1. Señalética según NTP 399.010 y RNE A.130.\n2. Extintores cada 20 m de recorrido como máximo.\n3. Rutas de evacuación libres de obstáculos.',
 mon:'1. Montaje por personal capacitado según manual del fabricante.\n2. Verificar capacidad portante del apoyo.\n3. No retirar elementos durante el uso.'
};
function paso2(m,e,p,volver,edit){
  const g=p[1],n=(X.meta&&X.meta.esp===e.k?1:0)+1;
  const F=(edit&&X.meta&&X.meta.f)||{},RT=edit&&X.meta&&X.meta.rt,prev=RT||rtGuardado();
  const code=e.c+'-'+String(n).padStart(2,'0');
  const fld=(id,lab,val,cls='',type='text')=>`<div class="f ${cls}"><label for="${id}">${lab}</label><input id="${id}" type="${type}" value="${esc(val??'')}"></div>`;
  let gen='';
  if(g==='amb')gen=`<div class="cx-sec">Ambientes</div><div class="cx-form"><div class="f full"><label for="fAmb">Una fila por línea: <b>fondo: ambiente ancho, ambiente ancho</b> (metros)</label><textarea id="fAmb" rows="4">${esc(F.amb||EJ_AMB)}</textarea></div>${fld('fMuro','Espesor de muro (cm)',F.muro||'15')}</div>`;
  if(g==='grid'){const md=p[2];gen=`<div class="cx-sec">Ejes y elementos</div><div class="cx-form">${fld('fEjx','Distancias entre ejes 1, 2, 3… (m)',F.ejx||'4.00, 4.50, 4.00')}${fld('fEjy','Distancias entre ejes A, B, C… (m)',F.ejy||'5.00, 4.00')}${md!=='rep'?fld('fCol','Columna (cm)',F.col||'30x30'):''}${md==='zap'?fld('fZap','Zapata (cm)',F.zap||'150x150'):''}${md==='vig'||md==='losa'||md==='losam'?fld('fViga','Ancho de viga (cm)',F.viga||'25')+fld('fVigah','Peralte de viga (cm)',F.vigah||'50'):''}${md==='losa'||md==='losam'?fld('fLosah','Espesor de losa (cm)',F.losah||(md==='losa'?'20':'15')):''}</div>`}
  if(g==='peri')gen=`<div class="cx-sec">Vértices del terreno</div><div class="cx-form"><div class="f full"><label for="fPeri">Un vértice por línea: <b>nombre este, norte</b> (coordenadas UTM o locales en metros, decimales con punto)</label><textarea id="fPeri" rows="5">${esc(F.peri||EJ_PERI)}</textarea></div></div>`;
  if(!g&&e.base)gen=`<label class="cx-chk"><input type="checkbox" id="fBase" ${edit&&!F.amb?'':'checked'}> Dibujar una planta base por ambientes para trazar encima</label><div id="fBaseW"><div class="cx-form"><div class="f full"><label for="fAmb">Una fila por línea: <b>fondo: ambiente ancho, ambiente ancho</b> (metros)</label><textarea id="fAmb" rows="4">${esc(F.amb||EJ_AMB)}</textarea></div></div><p class="hint">También puedes abrir el DXF de arquitectura desde el panel "Archivo" del editor.</p></div>`;
  m.el.querySelector('.cx-bd').outerHTML=`<div class="cx-main" style="flex:1"><button class="cx-back">← Volver al catálogo</button><h3>${esc(p[0])}</h3><p>${e.n} · ${g?GEN_TXT[g]:'Lámina con rótulo, capas, símbolos y leyenda automática'}</p>
    ${gen}
    <div class="cx-sec">Rótulo</div>
    <div class="cx-form">${fld('rProy','Proyecto',prev.proyecto||'VIVIENDA UNIFAMILIAR','full')}${fld('rProp','Propietario',prev.propietario||'')}${fld('rUbi','Ubicación',prev.ubicacion||'')}${fld('rProf','Profesional responsable',prev.profesional||'')}${fld('rReg','Registro (CIP / CAP)',prev.registro||'')}${fld('rLam','Lámina',RT&&RT.lam||code)}${fld('rFec','Fecha',RT&&RT.fecha||hoy())}</div>
    ${edit?'<p class="hint">Al actualizar, el plano se vuelve a dibujar con estos datos. Los símbolos que agregaste a mano se borran.</p>':''}
  </div><div class="cx-ft"><span class="cx-err" id="cxE" role="alert"></span><button class="b" id="cxCan">Cancelar</button><button class="b p" id="cxOk">${edit?'Actualizar plano':'Crear plano'}</button></div>`;
  const q=s=>m.el.querySelector(s);
  if(q('#cxQ'))q('#cxQ').hidden=true;
  q('.cx-back').onclick=()=>{m.close();abrirCatalogo(e.k)};
  q('#cxCan').onclick=m.close;
  if(q('#fBase'))q('#fBase').onchange=()=>{q('#fBaseW').hidden=!q('#fBase').checked};
  void volver;
  q('#cxOk').onclick=()=>{
    const v=id=>q('#'+id)?q('#'+id).value:'';
    const rt={...(RT||{}),proyecto:v('rProy'),propietario:v('rProp'),ubicacion:v('rUbi'),profesional:v('rProf'),registro:v('rReg'),lam:v('rLam'),fecha:v('rFec'),plano:p[0].replace(/^Planos? de /,'').toUpperCase(),rev:(RT&&RT.rev)||'0'};
    try{localStorage.setItem(RT_KEY,JSON.stringify({proyecto:rt.proyecto,propietario:rt.propietario,ubicacion:rt.ubicacion,profesional:rt.profesional,registro:rt.registro}))}catch(_){}
    try{
      const f={amb:v('fAmb'),muro:v('fMuro'),ejx:v('fEjx'),ejy:v('fEjy'),col:v('fCol'),zap:v('fZap'),viga:v('fViga'),vigah:v('fVigah'),losah:v('fLosah'),peri:v('fPeri'),base:q('#fBase')&&q('#fBase').checked?'1':''};
      generar(e,p,f,rt,(edit&&X.meta&&X.meta.notas)||NOTAS[e.k]||'');
      m.close();
      X.status(edit?'Plano actualizado con tus datos.':g?'Plano generado. Agrega símbolos desde el panel izquierdo; la leyenda se arma sola.':'Lámina lista. Elige un símbolo en el panel izquierdo y haz clic en el plano.');
    }catch(err){q('#cxE').textContent=err.message||String(err)}
  };
}

/* ---------- metrado y presupuesto referencial (planos de estructuras) ---------- */
const PU_KEY='planora-precios';
const PU_DEF={exc:{n:'Excavación manual',u:'m³',p:35},sol:{n:'Solado e = 0.10 m',u:'m²',p:30},con:{n:"Concreto f'c 210 kg/cm²",u:'m³',p:450},
  ace:{n:'Acero corrugado fy 4200',u:'kg',p:5.5},enc:{n:'Encofrado y desencofrado',u:'m²',p:48},lad:{n:'Ladrillo de techo 30×30',u:'und',p:3.2}};
const CU_DEF={zap:50,col:130,vig:110,losam:80,losa:3.5}; // acero: kg por m³ de concreto (aligerada: kg por m²)
const CU_TXT={zap:'Acero en zapatas (kg/m³)',col:'Acero en columnas (kg/m³)',vig:'Acero en vigas (kg/m³)',losam:'Acero en losa maciza (kg/m³)',losa:'Acero en losa aligerada (kg/m²)'};
const precios=()=>{let s={};try{s=JSON.parse(localStorage.getItem(PU_KEY)||'{}')||{}}catch(_){}const o={};for(const k in PU_DEF)o[k]={...PU_DEF[k],p:+s[k]>=0&&s[k]!==''&&s[k]!=null?+s[k]:PU_DEF[k].p};return o};
const soles=v=>'S/ '+(+v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const cant=v=>(+v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
function conMetrado(p){return p&&p[1]==='grid'&&p[2]!=='rep'&&!/met[aá]lic/i.test(p[0])}
function metrado(f,p){
  if(!conMetrado(p))return null;
  const modo=p[2],sx=lista(f.ejx).slice(0,14),sy=lista(f.ejy).slice(0,10);
  if(!sx.length||!sy.length)return null;
  const nx=sx.length+1,ny=sy.length+1,N=nx*ny,W=sx.reduce((a,b)=>a+b,0),H=sy.reduce((a,b)=>a+b,0);
  const [cb,ch]=dims(f.col).map(v=>v/100),[zb,zh]=dims(f.zap).map(v=>v/100);
  const vb=(num(f.viga)||0)/100,vh=(num(f.vigah)||50)/100,hL=(num(f.losah)||(modo==='losa'?20:15))/100;
  const cu=k=>num(f['cu_'+k])>0?num(f['cu_'+k]):CU_DEF[k];
  const PU=precios(),it=[];
  const add=(k,q,det)=>{if(q>0)it.push({k,n:PU[k].n,u:PU[k].u,q:PU[k].u==='und'?Math.ceil(q):Math.round(q*100)/100,p:PU[k].p,det})};
  const Lvig=ny*sx.reduce((a,s)=>a+Math.max(0,s-cb),0)+nx*sy.reduce((a,s)=>a+Math.max(0,s-ch),0);
  if(modo==='zap'){
    const hz=(num(f.zaph)||60)/100,pe=num(f.exc)||1.5,vz=zb*zh*hz*N;
    add('exc',zb*zh*pe*N,`${N} zapatas × ${m2(zb)} × ${m2(zh)} × ${m2(pe)} m de profundidad`);
    add('sol',zb*zh*N,`${N} zapatas × ${m2(zb)} × ${m2(zh)} m`);
    add('con',vz,`${N} zapatas × ${m2(zb)} × ${m2(zh)} × ${m2(hz)} m de peralte`);
    add('ace',vz*cu('zap'),`${m2(vz)} m³ × ${cu('zap')} kg/m³`);
  }else if(modo==='col'){
    const h=num(f.alt)||3,vc=cb*ch*h*N;
    add('con',vc,`${N} columnas × ${m2(cb)} × ${m2(ch)} × ${m2(h)} m de altura`);
    add('enc',2*(cb+ch)*h*N,`${N} columnas × perímetro ${m2(2*(cb+ch))} × ${m2(h)} m`);
    add('ace',vc*cu('col'),`${m2(vc)} m³ × ${cu('col')} kg/m³`);
  }else if(modo==='vig'){
    const vv=vb*vh*Lvig;
    add('con',vv,`${m2(Lvig)} m de vigas × ${m2(vb)} × ${m2(vh)}`);
    add('enc',(vb+2*vh)*Lvig,`${m2(Lvig)} m × (fondo ${m2(vb)} + 2 lados de ${m2(vh)})`);
    add('ace',vv*cu('vig'),`${m2(vv)} m³ × ${cu('vig')} kg/m³`);
  }else if(modo==='losa'||modo==='losam'){
    const A=Math.max(0,W*H-vb*Lvig-N*cb*ch);
    if(modo==='losa'){
      const hc=Math.round(hL*100),c=hc<=17?.08:hc<=20?.0875:hc<=25?.1:.1125;
      add('con',A*c,`${m2(A)} m² de losa h=${m2(hL)} × ${c} m³/m²`);
      add('lad',A*8.33,`${m2(A)} m² × 8.33 ladrillos/m²`);
      add('enc',A,`${m2(A)} m² de losa`);
      add('ace',A*cu('losa'),`${m2(A)} m² × ${cu('losa')} kg/m²`);
    }else{
      add('con',A*hL,`${m2(A)} m² × ${m2(hL)} m de espesor`);
      add('enc',A,`${m2(A)} m² de losa`);
      add('ace',A*hL*cu('losam'),`${m2(A*hL)} m³ × ${cu('losam')} kg/m³`);
    }
  }
  if(!it.length)return null;
  for(const x of it)x.t=Math.round(x.q*x.p*100)/100;
  const total=it.reduce((a,x)=>a+x.t,0);
  return{items:it,total,area:W*H,modo,cuK:modo};
}
// cuadro en la lámina, debajo del cuadro de elementos
function cuadroMt(mt,conPrecio,prev){
  let y=12;for(const p of prev||[]){const b=bbox([p]);y=Math.max(y,b.y2+4)}
  const cols=conPrecio?[['PARTIDA',30],['UND',7],['METRADO',13],['P.U.',11],['PARCIAL S/',15]]:[['PARTIDA',44],['UND',10],['METRADO',22]];
  const rows=mt.items.map(x=>conPrecio?[x.n,x.u,cant(x.q),cant(x.p),cant(x.t)]:[x.n,x.u,cant(x.q)]);
  const foot=conPrecio?['TOTAL REFERENCIAL: '+soles(mt.total)]:[];
  const o=tabla(332,y,conPrecio?'METRADO Y PRESUPUESTO REFERENCIAL':'METRADO REFERENCIAL',cols,rows,foot);
  const b=bbox(o);o.push({...Tx(332,b.y2+2.6,'Referencial: verificar con el ingeniero responsable.',1.05,'TEXTO'),ct:1});
  return o;
}
/* Excel (.xlsx) del presupuesto, sin librerías */
const CRC32=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function zipN(files){
  const enc=new TextEncoder(),parts=[],cds=[];let off=0;
  for(const [name,text] of files){
    const d=enc.encode(text),nm=enc.encode(name);let c=0xFFFFFFFF;for(const b of d)c=CRC32[(c^b)&255]^(c>>>8);c=(c^0xFFFFFFFF)>>>0;
    const lh=new DataView(new ArrayBuffer(30));lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x800,true);lh.setUint32(14,c,true);lh.setUint32(18,d.length,true);lh.setUint32(22,d.length,true);lh.setUint16(26,nm.length,true);
    const ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x800,true);ch.setUint32(16,c,true);ch.setUint32(20,d.length,true);ch.setUint32(24,d.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    parts.push(lh,nm,d);cds.push(ch,nm);off+=30+nm.length+d.length;
  }
  const cdLen=cds.reduce((a,x)=>a+(x.byteLength??x.length),0);
  const ed=new DataView(new ArrayBuffer(22));ed.setUint32(0,0x06054b50,true);ed.setUint16(8,files.length,true);ed.setUint16(10,files.length,true);ed.setUint32(12,cdLen,true);ed.setUint32(16,off,true);
  return new Blob([...parts,...cds,ed],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xlsxPresupuesto(mt,meta){
  const x=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const S=(r,c,v,st=0)=>`<c r="${c}${r}" t="inlineStr"${st?` s="${st}"`:''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const Nn=(r,c,v,st=3)=>`<c r="${c}${r}" s="${st}"><v>${+v}</v></c>`;
  const Fm=(r,c,f,v,st=3)=>`<c r="${c}${r}" s="${st}"><f>${f}</f><v>${+v}</v></c>`;
  const rt=meta.rt||{},rows=[];let r=1;
  rows.push(`<row r="${r}">${S(r,'A','PRESUPUESTO REFERENCIAL · '+(meta.tipo||'').toUpperCase(),2)}</row>`);r+=2;
  for(const [l,v] of [['Proyecto',rt.proyecto],['Propietario',rt.propietario],['Ubicación',rt.ubicacion],['Profesional',rt.profesional],['Lámina',rt.lam],['Fecha',rt.fecha]])if(v){rows.push(`<row r="${r}">${S(r,'A',l,1)}${S(r,'B',v)}</row>`);r++}
  r++;const h=r;
  rows.push(`<row r="${r}">${['Ítem','Partida','Und','Metrado','P.U. (S/)','Parcial (S/)','Cálculo'].map((t,i)=>S(r,'ABCDEFG'[i],t,4)).join('')}</row>`);r++;
  const r0=r;mt.items.forEach((it,i)=>{rows.push(`<row r="${r}">${S(r,'A','01.'+String(i+1).padStart(2,'0'))}${S(r,'B',it.n)}${S(r,'C',it.u)}${Nn(r,'D',it.q)}${Nn(r,'E',it.p)}${Fm(r,'F',`D${r}*E${r}`,it.t)}${S(r,'G',it.det)}</row>`);r++});
  rows.push(`<row r="${r}">${S(r,'E','TOTAL',1)}${Fm(r,'F',`SUM(F${r0}:F${r-1})`,mt.total,5)}</row>`);r+=2;
  rows.push(`<row r="${r}">${S(r,'A','Metrado y precios referenciales, calculados por PLANORA desde las medidas del plano. Verificar con el ingeniero responsable.')}</row>`);
  void h;
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="3" width="7" customWidth="1"/><col min="4" max="6" width="14" customWidth="1"/><col min="7" max="7" width="52" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0201A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zipN([
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Presupuesto" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml',sheet],['xl/styles.xml',styles]
  ]);
}

/* dibuja el plano automático con sus datos (lo usan la ventana de nuevo plano y el panel automático) */
function generar(e,p,f,rt,notas){
  const g=p[1];let r={ents:[],den:e.den,cuadro:[]};
  if(g==='amb')r=genAmb(f,false);
  else if(g==='grid')r=genGrid(f,p[2]);
  else if(g==='peri')r=genPeri(f);
  else if(f.base&&f.amb)r=genAmb(f,true);
  const mt=metrado(f,p);
  if(mt&&f.mt!=='0')r.cuadro=[...(r.cuadro||[]),...cuadroMt(mt,f.mtp!=='0',r.cuadro)];
  const meta={esp:e.k,tipo:p[0],gen:g||'',rt,notas,f:Object.fromEntries(Object.entries(f).filter(([,x])=>x))};
  X.layers(e.lay,e.def);
  X.replace([...rotulo(meta,r.den),...r.ents,...(r.cuadro||[])],r.den,meta,vivo); // al escribir no se mueve la vista
  refrescarLeyenda(true);
}

/* ---------- panel automático: medidas a la izquierda, el plano se redibuja solo ---------- */
let autoKey='',vivo=false,tAuto=null;
function autoPanel(){
  const box=$('autoP');if(!box)return;
  const meta=X.meta,e=meta&&espK(meta.esp),p=e&&e.pl.find(x=>x[0]===meta.tipo);
  if(!p){box.innerHTML='';autoKey='';if(X.mode==='auto')X.setMode('cad');return}
  const key=meta.esp+'|'+meta.tipo;
  if(vivo&&key===autoKey&&box.childElementCount)return; // no repintar mientras escribe
  autoKey=key;
  const F=meta.f||{},g=p[1],md=p[2];
  const fld=(id,k,lab,def)=>`<div class="f"><label for="${id}">${lab}</label><input id="${id}" data-k="${k}" value="${esc(F[k]??def)}"></div>`;
  let h='';
  if(g==='amb')h=`<div class="f"><label for="aAmb">Ambientes: una fila por línea, <b>fondo: ambiente ancho, ambiente ancho</b> (m)</label><textarea id="aAmb" data-k="amb">${esc(F.amb||EJ_AMB)}</textarea></div>${fld('aMuro','muro','Espesor de muro (cm)','15')}`;
  else if(g==='grid')h=fld('aEjx','ejx','Distancias entre ejes 1, 2, 3… (m)','4.00, 4.50, 4.00')+fld('aEjy','ejy','Distancias entre ejes A, B, C… (m)','5.00, 4.00')
    +(md!=='rep'?fld('aCol','col','Columna (cm)','30x30'):'')+(md==='zap'?fld('aZap','zap','Zapata (cm)','150x150'):'')
    +(md==='vig'||md==='losa'||md==='losam'?fld('aViga','viga','Ancho de viga (cm)','25')+fld('aVigah','vigah','Peralte de viga (cm)','50'):'')
    +(md==='losa'||md==='losam'?fld('aLosah','losah','Espesor de losa (cm)',md==='losa'?'20':'15'):'')
    +(conMetrado(p)&&md==='col'?fld('aAlt','alt','Altura de columnas (m)','3.00'):'')
    +(conMetrado(p)&&md==='zap'?fld('aZaph','zaph','Peralte de zapata (cm)','60')+fld('aExc','exc','Profundidad de excavación (m)','1.50'):'');
  else if(g==='peri')h=`<div class="f"><label for="aPeri">Vértices: uno por línea, <b>nombre este, norte</b> (m)</label><textarea id="aPeri" data-k="peri">${esc(F.peri||EJ_PERI)}</textarea></div>`;
  else if(e.base)h=`<label class="f" style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="aBase" data-k="base" style="width:auto;height:auto" ${F.base||F.amb?'checked':''}> Planta base por ambientes</label><div class="f"><label for="aAmb">Ambientes: <b>fondo: ambiente ancho, …</b> (m)</label><textarea id="aAmb" data-k="amb">${esc(F.amb||EJ_AMB)}</textarea></div>`;
  box.innerHTML=`<div class="cx-cur"><small>${esc(e.n)} · ${g?'automático':'datos del plano'}</small><b>${esc(meta.tipo)}</b>
    <div class="bb"><button class="sb" id="aNew">Cambiar tipo de plano</button><button class="sb" id="aRt">Rótulo</button></div></div>
    <h2>${g?'Medidas':'Planta base'}</h2>
    ${h||'<p class="hint">Este plano se dibuja con símbolos. Ve a la pestaña <b>Dibujo CAD</b> y elígelos en el panel izquierdo.</p>'}
    <p class="ok" id="aSt" role="status">${h?'El plano se redibuja solo mientras escribes.':''}</p>
    ${h?'<p class="hint">Los símbolos que agregues en Dibujo CAD se borran si después cambias estas medidas.</p>':''}
    ${conMetrado(p)?`<h2>Metrado y presupuesto</h2><div id="aMt"></div>
      <label class="mt-ck"><input type="checkbox" data-k="mt" data-b ${F.mt==='0'?'':'checked'}> Mostrar el cuadro en la lámina</label>
      <label class="mt-ck"><input type="checkbox" data-k="mtp" data-b ${F.mtp==='0'?'':'checked'}> Con precios y total</label>
      <details class="mt-dt"><summary>Ajustar acero (cuantía)</summary>${fld('aCu','cu_'+md,CU_TXT[md],String(CU_DEF[md]))}<p class="hint">Cuantía típica de referencia. El armado real lo define el ingeniero.</p></details>
      <button class="tl mt-xl" id="aXls" type="button">Descargar presupuesto<small>Excel (.xlsx) con fórmulas</small></button>`:''}
    <button class="tl" id="aCad" style="width:100%;margin-top:12px">Ir a Dibujo CAD<small>agregar símbolos, textos y cotas</small></button>`;
  $('aNew').onclick=()=>abrirCatalogo();$('aRt').onclick=editarRotulo;$('aCad').onclick=()=>X.setMode('cad');
  const leer=()=>{const f={...(X.meta.f||{})};for(const el of box.querySelectorAll('[data-k]'))f[el.dataset.k]=el.type==='checkbox'?(el.checked?'1':(el.dataset.b!=null?'0':'')):el.value;if(e.base&&!g&&!f.base)f.amb='';return f};
  const go=()=>{const st=$('aSt');
    try{vivo=true;generar(e,p,leer(),X.meta.rt,X.meta.notas||'');st.className='ok';st.textContent='Plano actualizado.';pintarMt()}
    catch(err){st.className='err';st.textContent=err.message||String(err)}
    finally{vivo=false}};
  // presupuesto en vivo
  const pintarMt=()=>{const el=$('aMt');if(!el)return;const mt=metrado(X.meta.f||{},p);
    if(!mt){el.innerHTML='<p class="hint">Completa las medidas para ver el metrado.</p>';return}
    el.innerHTML=`<div class="mt-tot"><small>Costo estimado</small><b>${soles(mt.total)}</b><span>≈ ${soles(mt.total/(mt.area||1))} por m² de planta (${cant(mt.area)} m²)</span></div>
      ${mt.items.map(it=>`<div class="mt-it"><b>${esc(it.n)}</b><div class="mt-ln"><span>${cant(it.q)} ${it.u} ×</span><label class="mt-pu">S/<input data-pu="${it.k}" type="number" min="0" step="0.1" value="${it.p}" aria-label="Precio unitario de ${esc(it.n)} por ${it.u}"></label><span class="mt-par">${soles(it.t)}</span></div><small>${esc(it.det)}</small></div>`).join('')}
      <p class="hint">Precios de ejemplo (material y mano de obra): cámbialos por los de tu zona y se guardan para tus próximos planos.</p>`};
  pintarMt();
  box.oninput=box.onchange=ev=>{const t=ev.target;
    if(t.dataset.pu){let s={};try{s=JSON.parse(localStorage.getItem(PU_KEY)||'{}')||{}}catch(_){}s[t.dataset.pu]=t.value;try{localStorage.setItem(PU_KEY,JSON.stringify(s))}catch(_){}
      clearTimeout(tAuto);tAuto=setTimeout(()=>{const a=document.activeElement,k=a&&a.dataset.pu;go();if(k){const n=box.querySelector(`[data-pu="${k}"]`);if(n){n.focus();const v=n.value;n.value='';n.value=v}}},600);return}
    if(!t.dataset.k)return;clearTimeout(tAuto);tAuto=setTimeout(go,450)};
  const xl=$('aXls');if(xl)xl.onclick=async()=>{
    if(typeof puedeDescargar==='function'&&!(await puedeDescargar()))return;
    const mt=metrado(X.meta.f||{},p);if(!mt){X.status('Completa las medidas para calcular el presupuesto.');return}
    const nom=(typeof fileBase==='function'?fileBase():'plano')+'_presupuesto.xlsx',b=xlsxPresupuesto(mt,X.meta);
    if(typeof doSave==='function')doSave(nom,b);else{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=nom;a.click()}
  };
}
window.addEventListener('cad-meta',autoPanel);

/* ---------- rótulo editable y leyenda ---------- */
function refrescarRotulo(silencioso){
  const meta=X.meta;if(!meta)return;
  X.update(E=>[...E.filter(p=>!p.rt),...rotulo(meta,X.cden())],silencioso);
}
function refrescarLeyenda(silencioso){
  const meta=X.meta;if(!meta)return;
  X.update(E=>{const base=E.filter(p=>!p.lg);return[...base,...leyenda(base,meta)]},silencioso);
}
function editarRotulo(){
  const meta=X.meta;if(!meta)return;const r=meta.rt||{};
  const fld=(id,lab,val,cls='')=>`<div class="f ${cls}"><label for="${id}">${lab}</label><input id="${id}" value="${esc(val??'')}"></div>`;
  const m=modal(`<div class="cx-hd"><h2>Rótulo del plano</h2><button class="cx-x" aria-label="Cerrar">×</button></div>
    <div class="cx-main"><div class="cx-form">${fld('eProy','Proyecto',r.proyecto,'full')}${fld('ePlano','Nombre del plano',r.plano||meta.tipo,'full')}${fld('eProp','Propietario',r.propietario)}${fld('eUbi','Ubicación',r.ubicacion)}${fld('eProf','Profesional responsable',r.profesional)}${fld('eReg','Registro (CIP / CAP)',r.registro)}${fld('eLam','Lámina',r.lam)}${fld('eFec','Fecha',r.fecha)}${fld('eRev','Revisión',r.rev||'0')}
    <div class="f full"><label for="eNot">Notas (una por línea)</label><textarea id="eNot" rows="5">${esc(meta.notas||'')}</textarea></div></div><p class="hint">La escala del rótulo sigue a la escala elegida en el panel (1/${X.cden()}).</p></div>
    <div class="cx-ft"><span class="cx-err"></span><button class="b" data-c>Cancelar</button><button class="b p" data-ok>Guardar rótulo</button></div>`);
  const q=s=>m.el.querySelector(s);q('.cx-x').onclick=m.close;q('[data-c]').onclick=m.close;
  q('[data-ok]').onclick=()=>{const v=id=>q('#'+id).value;
    const nm={...meta,rt:{...r,proyecto:v('eProy'),plano:v('ePlano'),propietario:v('eProp'),ubicacion:v('eUbi'),profesional:v('eProf'),registro:v('eReg'),lam:v('eLam'),fecha:v('eFec'),rev:v('eRev')},notas:v('eNot')};
    X.setMeta(nm);refrescarRotulo();m.close()};
}

/* ---------- panel de símbolos en el editor ---------- */
let activo=null;
const incL=s=>{const m=String(s).match(/^(.*?)(\d+)$/);if(m)return m[1]+(+m[2]+1);if(/^[A-Ya-y]$/.test(s))return String.fromCharCode(s.charCodeAt(0)+1);return s};
function usar(k){
  const lab=()=>$('cxL').value,W=()=>Math.max(1,num($('cxW').value)||15);
  activo=k;marcar();
  if(TOOLS2[k]){const t=TOOLS2[k];
    X.ins({n:2,chain:true,hint:t.n+': clic en el inicio y en cada esquina. Esc termina. Espesor/ancho en el campo de abajo.',
      make(pts){const[a,b]=pts,dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);if(l<1e-6)return[];const h=W()*10/X.cden()/2,nx=-dy/l*h,ny=dx/l*h;const ly=X.meta&&espK(X.meta.esp)&&espK(X.meta.esp).lay.some(z=>z[0]===t.ly)?t.ly:(t.ly==='VIGAS'?'ESTRUCTURA':'MUROS');return[Ln(a.x+nx,a.y+ny,b.x+nx,b.y+ny,ly,.35,t.d),Ln(a.x-nx,a.y-ny,b.x-nx,b.y-ny,ly,.35,t.d)]},
      done(){}});return}
  const s=SY[k];if(!s)return;
  if(s.lbl&&$('cxL').dataset.k!==k){$('cxL').value=s.lbl;$('cxL').dataset.k=k}
  const pl={n:1,hint:s.n+': clic para insertar · R gira 90° · Esc termina.'+(s.lbl?' Cambia el texto en "Etiqueta".':''),
    make(pts){const p=pts[0],sc=s.u==='cm'?10/X.cden():1;const ly=layerFor(s.ly);return tf(s.d(ly,lab()),p.x,p.y,pl.rot||0,sc).map(e=>({...e,ly:e.ly===s.ly?ly:e.ly,sk:k}))},
    done(){if(s.lbl)$('cxL').value=incL(lab());const meta=X.meta;if(meta&&!X.E.some(p=>p.lg&&p.s===s.n))refrescarLeyenda(true)}};
  X.ins(pl);
}
function layerFor(ly){const meta=X.meta,e=meta&&espK(meta.esp);if(!e)return ly;return e.lay.some(z=>z[0]===ly)?ly:ly}
function marcar(){for(const b of document.querySelectorAll('#cxS [data-s]'))b.setAttribute('aria-pressed',b.dataset.s===activo&&X.tool==='ins')}
function panel(){
  const box=$('cx');if(!box)return;
  const meta=X.meta,e=meta?espK(meta.esp):espK('mon');
  if(meta&&e)X.layers(e.lay,null);
  const syms=e.sym;
  box.innerHTML=`<div class="cx-cur"><small>${meta?esc(e.n):'Andamio multidireccional'}</small><b>${meta?esc(meta.tipo):'Plano de montaje de andamio'}</b>
    <div class="bb"><button class="sb" id="cxNew">Cambiar tipo de plano</button>${meta?'<button class="sb" id="cxRt">Rótulo</button><button class="sb" id="cxLg">Actualizar leyenda</button>':''}</div></div>
    <h2>Símbolos y bloques</h2>
    <div class="cx-sym" id="cxS">${syms.map(k=>{if(TOOLS2[k]){const t=TOOLS2[k];const pv=[Ln(0,0,30,0,'x',.3),Ln(0,6,30,6,'x',.3)];return `<button data-s="${k}" aria-pressed="false" title="${esc(t.n)}">${svgPrev(pv)}<span class="tl2">${esc(t.n.replace(' (2 clics)',''))}</span></button>`}
      const s=SY[k];return s?`<button data-s="${k}" aria-pressed="false" title="${esc(s.n)}">${svgPrev(s.d(s.ly,s.lbl))}<span>${esc(s.n)}</span></button>`:''}).join('')}</div>
    <div class="r2"><div class="f"><label for="cxW">Muro / viga (cm)</label><input id="cxW" type="number" min="1" step="1" value="15"></div><div class="f"><label for="cxL">Etiqueta</label><input id="cxL" value="A"></div></div>
    <p class="hint">Clic en un símbolo y luego en el plano. <b>R</b> gira 90°. <b>Esc</b> termina. La leyenda se arma sola.</p>`;
  $('cxNew').onclick=()=>abrirCatalogo();
  if(meta){$('cxRt').onclick=editarRotulo;$('cxLg').onclick=()=>refrescarLeyenda()}
  $('cxS').onclick=ev=>{const b=ev.target.closest('[data-s]');if(b)usar(b.dataset.s)};
}
window.addEventListener('cad-meta',panel);
/* datos del plano actual: vuelve a abrir sus medidas para cambiarlas */
function datos(){
  const meta=X.meta,e=meta&&espK(meta.esp),p=e&&e.pl.find(x=>x[0]===meta.tipo);
  if(!p)return abrirCatalogo();
  const m=modal(`<div class="cx-hd"><h2>${esc(meta.tipo)}</h2><button class="cx-x" aria-label="Cerrar">×</button></div><div class="cx-bd"></div>`);
  m.el.querySelector('.cx-x').onclick=m.close;
  paso2(m,e,p,null,true);
}
/* la primera pestaña dice qué plano automático tienes abierto */
const corto=t=>{const s=String(t).replace(/^Planos?\s+(de\s+)?/i,'');return s.charAt(0).toUpperCase()+s.slice(1)};
function pestana(){
  const b=document.querySelector('[data-m="gen"]');if(!b)return;
  const meta=X.meta;
  if(!meta||X.mode==='gen'){b.textContent='Andamio automático';b.title='Generador automático de andamio';return}
  b.textContent=corto(meta.tipo)+(meta.gen?' · automático':'');
  b.title=meta.tipo+(meta.gen?' — '+GEN_TXT[meta.gen]+'. Pulsa para cambiar las medidas.':' — pulsa para cambiar los datos del plano.');
}
window.addEventListener('cad-meta',pestana);window.addEventListener('cad-mode',pestana);
document.addEventListener('keydown',e=>{if(e.key==='Escape')setTimeout(marcar,0)},true);
document.addEventListener('pointerup',()=>setTimeout(marcar,0));
$('cden').addEventListener('change',()=>{if(X.meta)refrescarRotulo(true)});
if($('nuevo'))$('nuevo').onclick=()=>abrirCatalogo();
if($('newsh'))$('newsh').onclick=()=>abrirCatalogo();
panel();pestana();autoPanel();
if(location.hash==='#nuevo'){abrirCatalogo();history.replaceState(null,'',location.pathname)}
else if(location.hash==='#andamio'){X.andamio();history.replaceState(null,'',location.pathname)}
// insertar un símbolo por código en coordenadas de hoja (mm); útil para pruebas y automatizaciones
function colocar(k,x,y,rot=0,lab){const sy=SY[k];if(!sy)return false;const sc=sy.u==='cm'?10/X.cden():1;
  X.update(E=>{const g=X.newGid();return[...E,...tf(sy.d(sy.ly,lab||sy.lbl),x,y,rot,sc).map(e=>({...e,sk:k,g}))]});refrescarLeyenda(true);return true}
window.Catalogo={abrir:abrirCatalogo,datos,colocar,ESP,SY};
})();
