// Compose the standalone interactive pages with the site's rendered navigation.
// Reuse both locale homepages so links, branding and footer credits track the site.
import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

for (const english of [false,true]) {
  const home=readFileSync(english?'dist/index.html':'dist/zh/index.html','utf8');
  const part=pattern=>{
    const match=home.match(pattern);
    assert.ok(match,'Expected site layout element: '+pattern);
    return match[0];
  };
  const theme=part(/<link[^>]+href="[^"]*harbour\/style\.css[^"]*"[^>]*>/);
  const header=part(/<header class="dj-header[^"]*"[^>]*>[\s\S]*?<\/header>/);
  const footer=part(/<footer class="dj-footer"[^>]*>[\s\S]*?<\/footer>/);
  for (const [resource,page] of [['transformer-3d','index.html'],['transformer-3d','basic.html'],['transformer-notes','index.html']]) {
    const base='/labs/'+resource+'/';
    const alternate=base+(english?'':'en/')+(page==='index.html'?'':page);
    const localized=header.replace(/<a\b[^>]*\bdata-language-switch\b[^>]*>/,tag=>tag.replace(/href="[^"]*"/,'href="'+alternate+'"')).replace(/ aria-current="page"/g,'').replace(/(<a href="[^"]*\/basic\.html")/,'$1 aria-current="page"');
    assert.ok(localized.includes('href="'+alternate+'"') && localized.includes('href="/2.5d/"'));
    const file='dist'+base+(english?'en/':'')+page;
    const prefix=english?'en/':'';
    const tabs=[
      ['/labs/transformer-3d/'+prefix+'basic.html',english?'Basics':'基础版'],
      ['/labs/transformer-3d/'+prefix,english?'3D Lab':'三维实验台'],
      ['/labs/transformer-notes/'+prefix,english?'Interactive notes':'交互讲义']
    ];
    const current=base+prefix+(page==='index.html'?'':page);
    const switcher='<nav class="lesson-switch" aria-label="Transformer">'+tabs.map(([href,label])=>
      '<a href="'+href+'"'+(href===current?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
    let html=readFileSync(file,'utf8');
    if(page==='basic.html') html=html.replace('</span> 三维实验台</h1>','</span> 基础版</h1>').replace('3D Lab · Basic model','Basics');
    const notes=resource==='transformer-notes';
    const searchTitle = notes
      ? (english ? 'How Transformers Work: Interactive Attention and Training Notes' : 'Transformer 工作原理：自注意力、训练与生成互动讲义')
      : page==='basic.html'
        ? (english ? 'Transformer Basics in 3D: Predict the Next Token' : 'Transformer 入门：用三维模型观察下一个词元的预测')
        : (english ? 'Transformer 3D Lab: Visualize Multi-Head Attention and Weights' : 'Transformer 3D 可视化实验台：多头注意力与模型权重');
    html=html.replace(/<title>[^<]*<\/title>/, '<title>'+searchTitle+' · Dr.Jingle</title>');
    html=html.replace('<head>','<head>'+theme+part(/<link[^>]+rel="icon"[^>]*>/)+'<script defer src="/harbour/navigation.js?v=3"></script>')
      .replace('</head>','<link rel="stylesheet" href="/labs/site-frame.css?v=2"></head>')
      .replace('<body>','<body '+(notes?'':'id="top" ')+'class="'+(notes?'learning-notes':'learning-lab')+'">'+localized+switcher)
      .replace('</body>',footer+'</body>');
    html=html.replace(/<meta name="theme-color" content="[^"]+">/,'<meta name="theme-color" content="#faf6ef">');
    writeFileSync(file,html);
  }
}
