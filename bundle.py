"""Package the web app as a portable offline HTML file. Python 3, no dependencies."""
import base64, json, sys
from pathlib import Path
def read(name):
    return Path(name).read_text()
def uri(name,mime):
    return 'data:'+mime+';base64,'+base64.b64encode(Path(name).read_bytes()).decode()
html=read('index.html')
html=html[:html.index('<link')]+'<style>'+read('style.css').replace('sky.webp',uri('sky.webp','image/webp'))+'</style>'+html[html.index('</head>'):]
worker=read('analysis.js').replace('export function','function')+'\n'+read('worker.js').split('\n',1)[1]
js=read('game.js').replace('export function','function')+'\n'+read('words.js').replace('export function','function')+'\n'+read('app.js').split('\n',2)[2]
js=js.replace("new Worker('./worker.js',{type:'module'})","new Worker(workerURL)").replace("'./demo.mp3'",json.dumps(uri('demo.mp3','audio/mpeg')))
js=js.split("if('serviceWorker'")[0]
js=js.replace("'./speech.js'", "URL.createObjectURL(new Blob(["+json.dumps(read('speech.js'))+"],{type:'text/javascript'}))")
script='<script>\n"use strict";\nconst workerURL=URL.createObjectURL(new Blob(['+json.dumps(worker)+"],{type:'text/javascript'}));\n"+js+'\n</script>'
Path(sys.argv[1] if len(sys.argv)>1 else 'BeatFlow.html').write_text(html.replace('<script type="module" src="app.js"></script>',script))
