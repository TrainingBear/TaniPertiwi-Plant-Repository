import json, urllib.request, urllib.error, time, subprocess, base64, socket, os
class Browser:
    def __init__(self, width=None):
        with socket.socket() as s, socket.socket() as bidi:
            s.bind(('127.0.0.1',0))
            bidi.bind(('127.0.0.1',0))
            port=s.getsockname()[1]
            websocket_port=bidi.getsockname()[1]
        self.base=f'http://127.0.0.1:{port}'
        self.driver=subprocess.Popen([os.getenv('GECKODRIVER','geckodriver'),'--port',str(port),
            '--websocket-port',str(websocket_port)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        self.wait(lambda:self.call('GET','/status')['ready'])
        value=self.call('POST','/session',{'capabilities':{'alwaysMatch':{
            'browserName':'firefox','webSocketUrl':bool(width),'unhandledPromptBehavior':'ignore',
            'moz:firefoxOptions':{'args':['-headless'],'prefs':{
                'browser.shell.checkDefaultBrowser':False,'browser.startup.homepage_override.mstone':'ignore',
                'browser.newtabpage.enabled':False}}}}})
        self.base+='/session/'+value['sessionId']
        try:
            if width: self.viewport(value['capabilities']['webSocketUrl'],width)
            else: self.resize(1250)
        except Exception:
            self.close()
            raise
    def viewport(self,url,width):
        # The OS window manager clamps window/rect to 500px. BiDi sets the CSS viewport itself.
        import websocket
        ws=websocket.create_connection(url,suppress_origin=True,timeout=15)
        try:
            def send(i,method,params):
                ws.send(json.dumps(dict(id=i,method=method,params=params)))
                message=json.loads(ws.recv())
                assert message.get('type')=='success',message
                return message['result']
            context=send(1,'browsingContext.getTree',{})['contexts'][0]['context']
            send(2,'browsingContext.setViewport',dict(context=context,viewport=dict(width=width,height=800)))
            assert self.js('return innerWidth')==width
        finally:
            ws.close()
    def call(self,method,path,data=None):
        req=urllib.request.Request(self.base+path,method=method,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
        try:
            with urllib.request.urlopen(req,timeout=120) as res: return json.load(res)['value']
        except urllib.error.HTTPError as e: raise RuntimeError(e.read()[:500])
    def close(self):
        try: self.call('DELETE','')
        finally: self.driver.terminate()
    def wait(self,fn):
        start=time.time()
        while time.time()-start<25:
            try:
                v=fn()
                if v: return v
            except urllib.error.URLError: pass
            time.sleep(.1)
        raise AssertionError(self.js('return document.body?.innerText.slice(-1600) ?? document.readyState'))
    def go(self,url): self.call('POST','/url',{'url':url})
    def confirm(self,expected):
        def prompt():
            try: return self.call('GET','/alert/text')
            except RuntimeError as e:
                if 'no such alert' in str(e): return False
                raise
        assert expected in self.wait(prompt)
        self.call('POST','/alert/accept',{})
    def js(self,script,*args): return self.call('POST','/execute/sync',{'script':script,'args':args})
    def resize(self,width):
        self.call('POST','/window/rect',{'width':width,'height':900})
    def shot(self,name):
        with open(name+'.png','wb') as f: f.write(base64.b64decode(self.call('GET','/screenshot')))
    def element(self,selector):
        return next(iter(self.wait(lambda:self.js('return document.querySelector(arguments[0])',selector)).values()))
    def click(self,selector):
        def dispatch():
            try:
                element = self.element(selector)
                # WebDriver scrolls to the viewport edge without accounting for a sticky action bar.
                self.js('document.querySelector(arguments[0]).scrollIntoView({block:"center"})',selector)
                self.call('POST','/element/'+element+'/click',{})
                return True
            except RuntimeError as e:
                if 'stale element reference' in str(e): return False
                raise
        self.wait(dispatch)
    def type(self,selector,value):
        el=self.element(selector)
        self.call('POST','/element/'+el+'/clear',{})
        self.call('POST','/element/'+el+'/value',{'text':value})
    def has(self, text):
        # A navigation can replace the document between WebDriver polls.
        return self.wait(lambda: self.js('return document.body?.innerText.includes(arguments[0]) ?? false', text))
    def keyboard(self,key):
        self.call('POST','/actions',{'actions':[{'type':'key','id':'keys','actions':[{'type':'keyDown','value':key},{'type':'keyUp','value':key}]}]})
