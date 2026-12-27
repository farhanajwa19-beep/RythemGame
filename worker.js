import {analyze} from './analysis.js'
onmessage=({data})=>postMessage(analyze(data.samples,data.rate,data.mode))
