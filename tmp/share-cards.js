/* Blog yazısı ve Fırsat paylaşım kartları — Story 9:16 + Gönderi 3:4 */
(function(){
  var OR='#E8622A';
  var AYL=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  function dfmt(s,up){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return '';var t=(+m[3])+' '+AYL[+m[2]-1]+' '+m[1];return up?t.toLocaleUpperCase('tr-TR'):t;}
  window.rcLoadImg=function(url){return new Promise(function(res){if(!url)return res(null);
    var src=String(url).indexOf('https://firebasestorage.googleapis.com/')===0?'/api/img?u='+encodeURIComponent(url):url;
    var im=new Image();im.crossOrigin='anonymous';im.onload=function(){res(im);};im.onerror=function(){res(null);};im.src=src;setTimeout(function(){res(null);},9000);});};
  function cover(ctx,im,x,y,w,h){var s=Math.max(w/im.width,h/im.height),iw=im.width*s,ih=im.height*s;ctx.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih);}
  function night(ctx,W,H,cy){var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#17181D');g.addColorStop(1,'#0B0B0E');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.save();for(var i=0;i<6;i++){ctx.beginPath();ctx.arc(W*0.98,cy,330+i*62,0,Math.PI*2);ctx.lineWidth=40;ctx.strokeStyle='rgba(232,98,42,'+(0.22-i*0.03)+')';ctx.stroke();}ctx.restore();}
  function fitLines(ctx,K,txt,w,max,min,maxLines,weight,fam){var fs=max,lines;
    while(true){ctx.font=weight+' '+fs+'px '+fam;lines=K.wrap(ctx,txt,w,maxLines+1);if(lines.length<=maxLines&&lines.every(function(l){return ctx.measureText(l).width<=w;}))break;fs-=2;if(fs<min){ctx.font=weight+' '+min+'px '+fam;lines=K.wrap(ctx,txt,w,maxLines);fs=min;break;}}
    return {fs:fs,lines:lines};}
  function pill(ctx,K,x,y,txt,bg,fg,fs,h,rightAlign){ctx.font='800 '+fs+'px Inter, sans-serif';K.sp(ctx,'4px');var w=ctx.measureText(txt).width+52;if(rightAlign)x=x-w;
    K.rrect(ctx,x,y,w,h,h/2);ctx.fillStyle=bg;ctx.fill();ctx.fillStyle=fg;ctx.textBaseline='middle';ctx.fillText(txt,x+26,y+h/2+1);ctx.textBaseline='alphabetic';K.sp(ctx,'0px');return w;}
  function plain(html){var s=String(html||'').replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();return s;}
  function excerpt(p){var s=String(p.metaDesc||'').trim();if(!s)s=plain(String(p.body||'').slice(0,8000));return s.length>170?s.slice(0,167).replace(/\s+\S*$/,'')+'…':s;}
  window.rcBlogReadMin=function(p){var n=plain(p.body).split(' ').length;return Math.max(1,Math.round(n/200));};
  function cta(ctx,K,x,y,w,h,label,bg,fg,fs){K.rrect(ctx,x,y,w,h,h/2);ctx.fillStyle=bg;ctx.fill();ctx.font='900 '+fs+'px Archivo, sans-serif';ctx.fillStyle=fg;ctx.textBaseline='middle';
    var tw=ctx.measureText(label).width,ax=34;ctx.textAlign='left';var sx=x+(w-tw-ax-22)/2;ctx.fillText(label,sx,y+h/2+2);
    var cx=sx+tw+22,cy=y+h/2;ctx.lineWidth=fs*0.11;ctx.strokeStyle=fg;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+ax,cy);ctx.moveTo(cx+ax-13,cy-13);ctx.lineTo(cx+ax,cy);ctx.lineTo(cx+ax-13,cy+13);ctx.stroke();ctx.textBaseline='alphabetic';}

  // ═══ BLOG ═══
  window.rcBlogCardDraw=async function(cv,p,o){
    var K=window.rrKit;await K.fonts();var lg=await K.logo();
    if(o.img===undefined)o.img=await window.rcLoadImg(p.coverUrl);
    var story=o.fmt!=='post',W=1080,H=story?1920:1440;cv.width=W;cv.height=H;var ctx=cv.getContext('2d');
    var X=72,CW=W-2*X,im=o.img,panel=o.theme==='panel'&&!!im,muted='rgba(255,255,255,.78)';
    // 1) yerleşim (alttan yukarı)
    var mb=story?112:84,bh=story?104:92,ctaY=H-mb-bh,yb=ctaY-(story?50:42),exL=[],exY=0;
    if(story){var ex=excerpt(p);if(ex){ctx.font='500 37px Inter, sans-serif';exL=K.wrap(ctx,ex,CW,2);var eh=exL.length*54;exY=yb-eh;yb-=eh+38;}}
    var ft=fitLines(ctx,K,String(p.title||'Yazı').trim(),CW,story?100:84,story?58:50,story?4:3,'900','Archivo, sans-serif');
    var lh2=ft.fs*1.05,th=ft.lines.length*lh2,tY=yb-th;yb-=th+34;var kY=yb;   // kY: kicker taban çizgisi
    // 2) arka plan
    if(!im)night(ctx,W,H,story?H*0.14:H*0.16);
    else if(panel){
      ctx.fillStyle='#0E0F13';ctx.fillRect(0,0,W,H);var cut=story?120:90,ph=Math.max(380,Math.min(story?1000:760,kY-62-cut-34));
      ctx.save();ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(W,0);ctx.lineTo(W,ph);ctx.lineTo(0,ph+cut);ctx.closePath();ctx.clip();cover(ctx,im,0,0,W,ph+cut);
      var g=ctx.createLinearGradient(0,0,0,ph+cut);g.addColorStop(0,'rgba(0,0,0,.62)');g.addColorStop(.32,'rgba(0,0,0,0)');g.addColorStop(.8,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(14,15,19,.5)');ctx.fillStyle=g;ctx.fillRect(0,0,W,ph+cut);ctx.restore();
      ctx.beginPath();ctx.moveTo(0,ph+cut);ctx.lineTo(W,ph);ctx.lineTo(W,ph+18);ctx.lineTo(0,ph+cut+18);ctx.closePath();ctx.fillStyle=OR;ctx.fill();
    }else{
      cover(ctx,im,0,0,W,H);var g1=ctx.createLinearGradient(0,0,0,H*0.3);g1.addColorStop(0,'rgba(0,0,0,.66)');g1.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g1;ctx.fillRect(0,0,W,H*0.3);
      var g2=ctx.createLinearGradient(0,H*0.3,0,H);g2.addColorStop(0,'rgba(8,8,10,0)');g2.addColorStop(.42,'rgba(8,8,10,.62)');g2.addColorStop(1,'rgba(8,8,10,.97)');ctx.fillStyle=g2;ctx.fillRect(0,H*0.3,W,H*0.7);}
    // 3) üst satır
    var ty=story?92:64;
    if(lg){var lw=story?290:236,lh=lw*lg.height/lg.width;ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=18;ctx.drawImage(lg,X,ty,lw,lh);ctx.restore();}
    pill(ctx,K,W-X,ty+(story?4:0),String(p.kategori||'Haber').toLocaleUpperCase('tr-TR'),OR,'#fff',story?26:24,story?64:58,true);
    // 4) alt blok
    cta(ctx,K,X,ctaY,story?420:380,bh,'YAZIYI OKU',OR,'#fff',story?40:36);
    ctx.font='700 '+(story?28:26)+'px Inter, sans-serif';ctx.fillStyle=muted;ctx.textAlign='right';ctx.fillText('runclubturkiye.com/haber',W-X,ctaY+bh/2+9);ctx.textAlign='left';
    if(exL.length){ctx.font='500 37px Inter, sans-serif';ctx.fillStyle=muted;exL.forEach(function(l,i){ctx.fillText(l,X,exY+54*i+40);});}
    ctx.fillStyle='#fff';ctx.font='900 '+ft.fs+'px Archivo, sans-serif';
    ctx.save();ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=14;ft.lines.forEach(function(l,i){ctx.fillText(l,X-2,tY+lh2*i+ft.fs*0.86);});ctx.restore();
    var meta=[(window.rcBlogReadMin(p))+' DK OKUMA'];var dt=dfmt(p.publishedAt,true);if(dt)meta.push(dt);
    ctx.fillStyle=OR;ctx.fillRect(X,kY-18,56,8);ctx.font='800 27px Inter, sans-serif';K.sp(ctx,'6px');ctx.fillStyle=OR;ctx.fillText('YENİ YAZI',X+82,kY-4);var kw=ctx.measureText('YENİ YAZI').width;
    ctx.font='700 25px Inter, sans-serif';K.sp(ctx,'3px');ctx.fillStyle=muted;ctx.fillText('·  '+meta.join('  ·  '),X+82+kw+26,kY-4);K.sp(ctx,'0px');
  };

  // ═══ FIRSAT ═══
  function lock(ctx,cx,cy,s,col){ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=s*0.16;ctx.lineCap='round';ctx.beginPath();ctx.arc(cx,cy-s*0.12,s*0.3,Math.PI,0);ctx.lineTo(cx+s*0.3,cy+s*0.05);ctx.moveTo(cx-s*0.3,cy+s*0.05);ctx.lineTo(cx-s*0.3,cy-s*0.12);ctx.stroke();
    var w=s*0.82,h=s*0.62;ctx.beginPath();ctx.moveTo(cx-w/2+8,cy);ctx.arcTo(cx+w/2,cy,cx+w/2,cy+h,8);ctx.arcTo(cx+w/2,cy+h,cx-w/2,cy+h,8);ctx.arcTo(cx-w/2,cy+h,cx-w/2,cy,8);ctx.arcTo(cx-w/2,cy,cx+w/2,cy,8);ctx.closePath();ctx.fill();ctx.restore();}
  window.rcDealCardDraw=async function(cv,f,o){
    var K=window.rrKit;await K.fonts();var lg=await K.logo();
    if(o.img===undefined)o.img=await window.rcLoadImg(f.imgUrl||f.bannerUrl);
    if(o.brand===undefined)o.brand=await window.rcLoadImg(f.logoUrl);
    var story=o.fmt!=='post',W=1080,H=story?1920:1440;cv.width=W;cv.height=H;var ctx=cv.getContext('2d');
    var X=72,CW=W-2*X,im=o.img,orange=o.theme==='orange'||!im,muted=orange?'rgba(255,255,255,.88)':'rgba(255,255,255,.78)',dark='#121010';
    if(orange){var g2=ctx.createLinearGradient(0,0,W,H);g2.addColorStop(0,'#F37B3F');g2.addColorStop(1,'#B53F17');ctx.fillStyle=g2;ctx.fillRect(0,0,W,H);
      ctx.save();for(var i=0;i<7;i++){ctx.beginPath();ctx.arc(W*0.98,story?H*0.12:H*0.14,300+i*62,0,Math.PI*2);ctx.lineWidth=40;ctx.strokeStyle='rgba(255,255,255,'+(0.11-i*0.013)+')';ctx.stroke();}ctx.restore();
      if(im){ctx.save();ctx.globalAlpha=1;var ih=story?560:420;ctx.beginPath();ctx.rect(0,0,W,ih);ctx.clip();cover(ctx,im,0,0,W,ih);var gg=ctx.createLinearGradient(0,0,0,ih);gg.addColorStop(0,'rgba(0,0,0,.35)');gg.addColorStop(.55,'rgba(0,0,0,0)');gg.addColorStop(1,'rgba(243,123,63,.96)');ctx.fillStyle=gg;ctx.fillRect(0,0,W,ih);ctx.restore();}}
    else{cover(ctx,im,0,0,W,H);ctx.fillStyle='rgba(10,10,12,.5)';ctx.fillRect(0,0,W,H);var gb=ctx.createLinearGradient(0,H*0.25,0,H);gb.addColorStop(0,'rgba(8,8,10,0)');gb.addColorStop(.5,'rgba(8,8,10,.7)');gb.addColorStop(1,'rgba(8,8,10,.97)');ctx.fillStyle=gb;ctx.fillRect(0,H*0.25,W,H*0.75);}
    // üst satır
    var ty=story?92:64;
    if(lg){var lw=story?290:236,lh=lw*lg.height/lg.width;if(orange&&!im){K.rrect(ctx,X-18,ty-14,lw+36,lh+28,22);ctx.fillStyle=dark;ctx.fill();}ctx.save();ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowBlur=16;ctx.drawImage(lg,X,ty,lw,lh);ctx.restore();}
    pill(ctx,K,W-X,ty+(story?4:0),'FIRSAT',orange?dark:'#fff',orange?'#fff':OR,story?26:24,story?64:58,true);
    // alt blok (alttan yukarı)
    var mb=story?104:78,bh=story?108:94,y=H-mb-bh;
    cta(ctx,K,X,y,CW,bh,'FIRSATI YAKALA',orange?dark:OR,'#fff',story?46:40);
    // geçerlilik
    var bt=dfmt(f.bitis,true),gap=story?42:30;
    y-=gap;if(bt){ctx.font='800 26px Inter, sans-serif';K.sp(ctx,'5px');ctx.fillStyle=muted;ctx.fillText('SON GÜN',X,y-(story?48:40));K.sp(ctx,'0px');ctx.font='900 '+(story?54:46)+'px Archivo, sans-serif';ctx.fillStyle='#fff';ctx.fillText(bt,X,y+(story?18:12));
      ctx.font='700 '+(story?27:25)+'px Inter, sans-serif';ctx.fillStyle=muted;ctx.textAlign='right';ctx.fillText('runclubturkiye.com/firsatlar',W-X,y+(story?16:10));ctx.textAlign='left';y-=(story?112:92);}
    // kupon bileti
    var th=story?158:130,tw=CW,tx=X,tyy=y-th,R=26,sx=tx+tw*0.64;
    ctx.save();ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=30;ctx.shadowOffsetY=10;ctx.beginPath();K.rrect(ctx,tx,tyy,tw,th,22);
    ctx.moveTo(tx+R,tyy+th/2);ctx.arc(tx,tyy+th/2,R,0,Math.PI*2,true);ctx.moveTo(tx+tw+R,tyy+th/2);ctx.arc(tx+tw,tyy+th/2,R,0,Math.PI*2,true);
    ctx.moveTo(sx+14,tyy);ctx.arc(sx,tyy,14,0,Math.PI*2,true);ctx.moveTo(sx+14,tyy+th);ctx.arc(sx,tyy+th,14,0,Math.PI*2,true);ctx.fillStyle='#fff';ctx.fill('evenodd');ctx.restore();
    ctx.save();ctx.setLineDash([10,9]);ctx.strokeStyle='rgba(18,16,16,.28)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(sx,tyy+26);ctx.lineTo(sx,tyy+th-26);ctx.stroke();ctx.restore();
    ctx.font='800 24px Inter, sans-serif';K.sp(ctx,'5px');ctx.fillStyle='#8a8580';ctx.fillText('KUPON KODU',tx+48,tyy+(story?52:44));K.sp(ctx,'0px');
    ctx.font='900 '+(story?64:52)+'px Archivo, sans-serif';ctx.fillStyle=dark;K.sp(ctx,'10px');ctx.fillText('●●●●●●●●',tx+44,tyy+th-(story?34:30));K.sp(ctx,'0px');
    lock(ctx,sx+(tx+tw-sx)/2,tyy+th/2-(story?28:22),story?54:46,OR);
    ctx.font='900 '+(story?28:24)+'px Archivo, sans-serif';ctx.fillStyle=dark;ctx.textAlign='center';ctx.fillText('KODU ÜYELER',sx+(tx+tw-sx)/2,tyy+th/2+(story?34:28));ctx.fillText('GÖRÜR',sx+(tx+tw-sx)/2,tyy+th/2+(story?66:56));ctx.textAlign='left';
    y=tyy-(story?60:46);
    // indirim etiketi (hafif eğik)
    var ind=String(f.indirim||'').trim(),num=ind.match(/%\s?\d+|\d+\s?%/),big=num?num[0].replace(/\s/g,''):'',sh=story?270:224,sw=CW-40;
    var cx=W/2,cy=y-sh/2;ctx.save();ctx.translate(cx,cy);ctx.rotate(-0.045);
    ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowBlur=34;ctx.shadowOffsetY=14;K.rrect(ctx,-sw/2,-sh/2,sw,sh,30);ctx.fillStyle=orange?dark:OR;ctx.fill();ctx.shadowColor='transparent';
    ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=3;ctx.setLineDash([3,12]);ctx.lineCap='round';K.rrect(ctx,-sw/2+16,-sh/2+16,sw-32,sh-32,20);ctx.stroke();ctx.setLineDash([]);
    ctx.textAlign='center';ctx.fillStyle=orange?OR:'#fff';ctx.font='800 '+(story?30:26)+'px Inter, sans-serif';K.sp(ctx,'8px');ctx.fillText('ÜYELERE ÖZEL',4,-sh/2+(story?66:54));K.sp(ctx,'0px');
    ctx.fillStyle='#fff';
    if(big){var bf=K.fitFont(ctx,big,'900','Archivo, sans-serif',story?170:132,80,sw*0.5);ctx.font='900 '+bf+'px Archivo, sans-serif';ctx.textAlign='right';ctx.fillText(big,-8,sh/2-(story?46:38));ctx.textAlign='left';ctx.font='900 '+(story?72:58)+'px Archivo, sans-serif';ctx.fillText('İNDİRİM',20,sh/2-(story?52:44));}
    else{var tf2=K.fitFont(ctx,'İNDİRİM','900','Archivo, sans-serif',story?150:118,60,sw-90);ctx.font='900 '+tf2+'px Archivo, sans-serif';ctx.fillText('İNDİRİM',0,sh/2-(story?44:36));}
    ctx.restore();y=cy-sh/2-(story?58:44);
    // başlık + marka
    var ft=fitLines(ctx,K,String(f.baslik||'Fırsat').trim(),CW,story?84:68,story?48:42,story?3:3,'900','Archivo, sans-serif'),lh2=ft.fs*1.05,thh=ft.lines.length*lh2;
    ctx.fillStyle='#fff';ctx.font='900 '+ft.fs+'px Archivo, sans-serif';ctx.save();ctx.shadowColor='rgba(0,0,0,.3)';ctx.shadowBlur=12;ft.lines.forEach(function(l,i){ctx.fillText(l,X-2,y-thh+lh2*i+ft.fs*0.86);});ctx.restore();y-=thh+(story?30:24);
    var br=String(f.marka||'').trim();
    if(br){var bs=story?96:80,bx=X;if(o.brand){ctx.save();ctx.beginPath();ctx.arc(bx+bs/2,y-bs/2,bs/2,0,Math.PI*2);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.clip();var s=Math.min((bs-14)/o.brand.width,(bs-14)/o.brand.height);ctx.drawImage(o.brand,bx+(bs-o.brand.width*s)/2,y-bs+(bs-o.brand.height*s)/2,o.brand.width*s,o.brand.height*s);ctx.restore();bx+=bs+26;}
      ctx.font='800 '+(story?32:28)+'px Inter, sans-serif';K.sp(ctx,'4px');ctx.fillStyle=muted;var bl=K.wrap(ctx,br.toLocaleUpperCase('tr-TR'),W-X-bx,2);bl.forEach(function(l,i){ctx.fillText(l,bx,y-bs/2+(story?10:8)+(i-(bl.length-1)/2)*(story?42:36));});K.sp(ctx,'0px');}
  };
})();
