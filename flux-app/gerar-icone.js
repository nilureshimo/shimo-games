"use strict";
// Ícone do Shimo Flux desenhado em código, sem fonte e sem binário no repo.
// Fundo da marca FIEL ao planejado/aprovado: preto com brilho branco forte
// subindo de baixo, grade fina visível esmaecendo pra cima e partículas
// quase invisíveis; símbolo branco grande com corte diagonal completo.
// (A versão anterior tinha o fundo fraco demais e não parecia o planejado.)
// Roda no postinstall e gera www/img/icone-{512,192}.png + icone-mask-512.png.
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const SETA=[[211,130],[301,90],[301,235],[371,235],[256,350],[141,235],[211,235]];
const BASE=[[161,395],[371,395],[351,440],[141,440]];
const CORTE=[[60,300],[452,144],[452,174],[60,330]];
const CENTRO=[256,265];
const ampliar=(pts,s)=>pts.map(([x,y])=>[CENTRO[0]+(x-CENTRO[0])*s,CENTRO[1]+(y-CENTRO[1])*s]);
function contem(p,x,y){let d=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[xi,yi]=p[i],[xj,yj]=p[j];if((yi>y)!==(yj>y)&&x<((xj-xi)*(y-yi))/(yj-yi)+xi)d=!d;}return d;}
const PARTICULAS=(()=>{let s=987654321;const r=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};
 return Array.from({length:80},()=>({x:r()*512,y:512-r()*420,r:0.9+r()*1.7,a:0.07+r()*0.12}));})();
function fundo(x,y){let v=0;
 for(const[rx,ry,a]of[[560,300,0.92],[340,190,0.6]]){const d=Math.hypot((x-256)/rx,(y-565)/ry);
  if(d<0.78)v+=a*Math.pow(1-d/0.78,1.35);}
 const fade=Math.max(0,Math.min(1,(y/512-0.05)/0.6));
 if(Math.floor(x)%28===0||Math.floor(y)%28===0)v+=0.11*fade;
 for(const p of PARTICULAS)if((x-p.x)**2+(y-p.y)**2<p.r*p.r)v+=p.a;
 return Math.min(1,v);}
function desenhar(tamanho,escala){
 const seta=ampliar(SETA,escala),baseForma=ampliar(BASE,escala),corte=ampliar(CORTE,escala);
 const passo=512/tamanho,linhas=[];
 const branco=(x,y)=>(contem(seta,x,y)||contem(baseForma,x,y))&&!contem(corte,x,y);
 for(let py=0;py<tamanho;py++){const linha=Buffer.alloc(1+tamanho);
  for(let px=0;px<tamanho;px++){let acertos=0;
   for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++)
    if(branco((px+(sx+0.5)/4)*passo,(py+(sy+0.5)/4)*passo))acertos++;
   const f=fundo((px+0.5)*passo,(py+0.5)*passo);
   linha[1+px]=Math.round((f+(1-f)*(acertos/16))*255);}
  linhas.push(linha);}
 return linhas;}
const CRC=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(b){let c=0xffffffff;for(const x of b)c=CRC[(c^x)&0xff]^(c>>>8);return(c^0xffffffff)>>>0;}
function bloco(tipo,dados){const cab=Buffer.alloc(4);cab.writeUInt32BE(dados.length);
 const corpo=Buffer.concat([Buffer.from(tipo,"ascii"),dados]);const rod=Buffer.alloc(4);
 rod.writeUInt32BE(crc32(corpo));return Buffer.concat([cab,corpo,rod]);}
function png(tamanho,linhas){const ihdr=Buffer.alloc(13);
 ihdr.writeUInt32BE(tamanho,0);ihdr.writeUInt32BE(tamanho,4);ihdr[8]=8;ihdr[9]=0;
 return Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),
  bloco("IHDR",ihdr),bloco("IDAT",zlib.deflateSync(Buffer.concat(linhas),{level:9})),
  bloco("IEND",Buffer.alloc(0))]);}
const destino=path.join(__dirname,"www","img");
fs.mkdirSync(destino,{recursive:true});
for(const[nome,tamanho,escala]of[["icone-512.png",512,1.15],["icone-192.png",192,1.15],["icone-mask-512.png",512,0.82]]){
 const dados=png(tamanho,desenhar(tamanho,escala));
 fs.writeFileSync(path.join(destino,nome),dados);
 console.log("Ícone gerado:",nome,`(${dados.length} bytes)`);}
