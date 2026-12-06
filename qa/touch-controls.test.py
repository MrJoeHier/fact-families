# Playwright QA for the keyboard-style iPad touch controls (Joe t383u). Start a static server on :18437 first. python3 qa/touch-controls.test.py
import sys, time, json
sys.path.insert(0,'/home/box/.local/lib/python3.13/site-packages')
from playwright.sync_api import sync_playwright
URL="http://127.0.0.1:18437/index.html?debug=1"
errs=[]
import os
SIZES=[(1180,820),(1024,768)]
def run(W,H):
  with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=br.new_context(viewport={'width':W,'height':H},has_touch=True,is_mobile=True,device_scale_factor=2)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
    cdp=ctx.new_cdp_session(pg)
    def touch(kind,pts):  # pts list of (id,x,y)
      cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pts]})
    pg.goto(URL); pg.wait_for_timeout(1500); print("errs0",errs)
    def center(sel,idx=0):
      b=pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.width,r.height]}",sel); return b[0]+b[2]/2,b[1]+b[3]/2
    def key(k):
      r=pg.evaluate("k=>{const r=document.querySelector('#dpad .kk[data-k='+k+']').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}",k); return r
    res={}
    for name,stop,lvl in [('crossing',1,1),('runner',2,1),('climb',4,1),('cave',3,1)]:
      pg.evaluate(f"window.__FF.arcTestStop({stop},{lvl})"); pg.wait_for_timeout(500)
      # wait for play mode
      for _ in range(60):
        if pg.evaluate("__FF.arc.S.mode")=="play": break
        pg.wait_for_timeout(250)
      else:
        # tap to skip intro
        pass
      r={}
      r['mode']=pg.evaluate("__FF.arc.S.mode"); r['engine']=pg.evaluate("__FF.arc.engine")
      r['hopBtn']=pg.evaluate("[...document.querySelectorAll('#climbscr .actb')].map(e=>e.textContent)")
      r['layout']=pg.evaluate("""()=>{const o={};for(const id of ['dpad','jumpb','digl','digr','arcpause']){const e=document.getElementById(id);if(e){const b=e.getBoundingClientRect();o[id]=[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)]}}const c=document.getElementById('arcv').getBoundingClientRect();o.canvas=[Math.round(c.left),Math.round(c.top),Math.round(c.width),Math.round(c.height)];return o}""")
      pg.screenshot(path=f'/tmp/ffqa/touch-{name}-{W}.png')
      pos=lambda: pg.evaluate("[__FF.arc.rex.x,__FF.arc.rex.y]")
      # press right
      x0=pos(); kx,ky=key('right'); touch('touchStart',[(1,kx,ky)]); pg.wait_for_timeout(150)
      r['inputRight']=pg.evaluate("[__FF.arc.input.left,__FF.arc.input.right]"); pg.wait_for_timeout(400); x1=pos()
      # slide to left without lifting
      lx,ly=key('left'); steps=8
      for i in range(1,steps+1): touch('touchMove',[(1,kx+(lx-kx)*i/steps,ky+(ly-ky)*i/steps)]); pg.wait_for_timeout(15)
      pg.wait_for_timeout(200); r['inputAfterSlide']=pg.evaluate("[__FF.arc.input.left,__FF.arc.input.right]")
      pg.wait_for_timeout(500); x2=pos()
      touch('touchEnd',[]); pg.wait_for_timeout(150)
      r['inputReleased']=pg.evaluate("[__FF.arc.input.left,__FF.arc.input.right,__FF.arc.input.up,__FF.arc.input.down]")
      r['pos']=[x0,x1,x2]
      # up key tap
      ux,uy=key('up'); y0=pos(); touch('touchStart',[(2,ux,uy)]); pg.wait_for_timeout(120); touch('touchEnd',[]); pg.wait_for_timeout(120)
      r['afterUpTap']=[y0,pos()]
      # multitouch: jump + right
      if pg.evaluate("!!document.getElementById('jumpb')"):
        jx,jy=center('#jumpb'); pg.wait_for_timeout(600)
        touch('touchStart',[(3,kx,ky)]); pg.wait_for_timeout(60)
        touch('touchStart',[(3,kx,ky),(4,jx,jy)]); pg.wait_for_timeout(60)
        r['multi']=pg.evaluate("[__FF.arc.input.right,__FF.arc.input.jump,document.getElementById('jumpb').className,document.getElementById('dpad').querySelector('.r').className]")
        pg.wait_for_timeout(150); r['rexState']=pg.evaluate("__FF.arc.rex.state")
        touch('touchEnd',[]); pg.wait_for_timeout(100)
        r['multiReleased']=pg.evaluate("[__FF.arc.input.right,__FF.arc.input.jump]")
      if name=='cave':
        # Joe t390u: ONE DIG bar (= Space) digs the way Rex faces; a short Left tap turns him, then DIG digs left
        r['caveBars']=pg.evaluate("[...document.querySelectorAll('#climbscr .actb')].map(e=>e.id+':'+e.textContent)")
        jx,jy=center('#jumpb'); pg.wait_for_timeout(500)
        # stand Rex on a floor tile where he could dig either side, facing right
        r['spot']=pg.evaluate("""() => { const a = __FF.arc, R = a.rules, rex = a.rex;
          const ok = (c, r, d) => R.diggable(c + d, r + 1) && !R.isSolid(c + d, r) && !R.isLadder(c + d, r) && !R.isRope(c + d, r) && !a.gold.some(g => !g.got && g.c === c + d && g.r === r);
          for (let r = R.ROWS - 2; r >= 0; r--) for (let c = 1; c < R.COLS - 1; c++) if (!R.isSolid(c, r) && !R.isLadder(c, r) && !R.isRope(c, r) && R.supported(c, r) && ok(c, r, 1) && ok(c, r, -1)) {
            a.guards().forEach(g => a.placeGuard(g.id, 0, 0)); Object.assign(rex, { c, r, tc: c, tr: r, p: 1, mv: null, digT: 0, face: 1 }); const sn = a.snapshot(); sn.holes = []; a.restore(sn); return [c, r, a.holes().length]; }
          return null; }""")
        h0=pg.evaluate("__FF.arc.holes().length")
        touch('touchStart',[(5,jx,jy)]); pg.wait_for_timeout(40); r['digOn']=pg.evaluate("document.getElementById('jumpb').className")
        pg.wait_for_timeout(60); r['digFacing']=pg.evaluate("[__FF.arc.rex.face, __FF.arc.holes().map(h => [h.c - __FF.arc.rex.c, h.r - __FF.arc.rex.r])]"); touch('touchEnd',[]); pg.wait_for_timeout(700)
        pg.evaluate("(() => { const a = __FF.arc, sn = a.snapshot(); sn.holes = []; sn.rex.digT = 0; a.restore(sn); })()")
        lx,ly=key('left'); touch('touchStart',[(6,lx,ly)]); pg.wait_for_timeout(60); touch('touchEnd',[]); pg.wait_for_timeout(80)
        c0=pg.evaluate("__FF.arc.rex.c")
        touch('touchStart',[(7,jx,jy)]); pg.wait_for_timeout(100); r['digLeft']=pg.evaluate("[__FF.arc.rex.face, __FF.arc.holes().map(h => [h.c - __FF.arc.rex.c, h.r - __FF.arc.rex.r]), __FF.arc.rex.c]"); touch('touchEnd',[])
        r['turnedInPlace']=r['digLeft'][2]==c0
        r['digOk']=r['digFacing'][1]==[[1,1]] and r['digLeft'][0]==-1 and r['digLeft'][1]==[[-1,1]] and r['turnedInPlace']
        print('  cave DIG bar digs facing right, then Left tap + DIG digs left:', 'ok' if r['digOk'] else 'FAIL')
      res[name]=r
    print(W,H,json.dumps(res)); print('ERRORS',errs)
    br.close()
for W,H in SIZES: run(W,H)
