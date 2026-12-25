import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const files = new Map([['/', ['index.html','text/html; charset=utf-8']], ['/app.js',['app.js','text/javascript; charset=utf-8']], ['/style.css',['style.css','text/css; charset=utf-8']], ['/manifest.webmanifest',['manifest.webmanifest','application/manifest+json']], ['/sw.js',['sw.js','text/javascript; charset=utf-8']], ['/icon-192.png',['icon-192.png','image/png']], ['/icon-512.png',['icon-512.png','image/png']], ['/apple-touch-icon.png',['apple-touch-icon.png','image/png']]]);
const schema = {type:'object',additionalProperties:false,properties:{question:{type:'string'},subject:{type:'string'},idea:{type:'string'},steps:{type:'array',items:{type:'string'}},answer:{type:'string'},note:{type:'string'}},required:['question','subject','idea','steps','answer','note']};
const server = http.createServer(async (req,res) => {
  const send = (status,body) => {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
  const route = new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET' && route==='/config'){send(200,{configured:!!process.env.OPENAI_API_KEY});return;}
  if(req.method==='GET' && files.has(route)) {
    const [file,type]=files.get(route);
    try {const data=await readFile(path.join(root,file));res.writeHead(200,{'Content-Type':type});res.end(data);} catch {send(500,{error:'页面文件读取失败。'});} return;
  }
  if(req.method!=='POST' || route!=='/solve') {send(404,{error:'页面不存在。'});return;}
  if(req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) {send(403,{error:'请从本地页面使用。'});return;}
  try {
    let size=0;const chunks=[];
    for await (const chunk of req) {size+=chunk.length;if(size>15*1024*1024){send(413,{error:'图片过大，请选择小于 10 MB 的照片。'});return;}chunks.push(chunk);}
    const {key,image}=JSON.parse(Buffer.concat(chunks).toString());
    const apiKey=typeof key==='string' && key.trim() || process.env.OPENAI_API_KEY;
    if(!apiKey) {send(400,{error:'请先填写 OpenAI API 密钥。'});return;}
    if(typeof image!=='string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) {send(400,{error:'请选择 JPG、PNG 或 WebP 图片。'});return;}
    const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(120000),body:JSON.stringify({model:'gpt-4.1-mini',store:false,input:[{role:'user',content:[{type:'input_text',text:'你是耐心的中文学习辅导老师。识别照片中的一道或多道学习题，给出题目文字、学科、面向初学者的简明解题思路、可核对的分步讲解和最终答案。多题时按题号组织每项。数学公式用易读的纯文本。看不清时明确指出缺失内容，不要猜测。note 填易错点或图片不清楚的提示，没有则填空字符串。'}, {type:'input_image',image_url:image}]}],text:{format:{type:'json_schema',name:'lesson',strict:true,schema}}})});
    const result=await response.json();
    if(!response.ok){send(502,{error:response.status===401?'API 密钥无效，请检查后重试。':response.status===429?'API 请求受限或余额不足，请检查账户。':'AI 服务暂时不可用，请稍后重试。'});return;}
    const output=(result.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('');
    if(!output){send(502,{error:'AI 未返回讲解，请换一张清晰的学习题照片。'});return;}
    send(200,JSON.parse(output));
  } catch {if(!res.headersSent)send(500,{error:'处理失败，请检查网络和图片后重试。'});}
});
server.listen(Number(process.env.PORT||3210),process.env.HOST||(process.env.RENDER?'0.0.0.0':'127.0.0.1'),()=>console.log(`学习助手已启动，端口 ${server.address().port}`));
