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
    const localized=header.replace(/<a\b[^>]*\bdata-language-switch\b[^>]*>/,tag=>tag.replace(/href="[^"]*"/,'href="'+alternate+'"')).replace(/ aria-current="page"/g,'').replace(/(<a href="[^"]*#transformer-learning")/,'$1 aria-current="page"');
    assert.ok(localized.includes('href="'+alternate+'"') && localized.includes('href="/2.5d/"'));
    const file='dist'+base+(english?'en/':'')+page;
    let html=readFileSync(file,'utf8');
    const notes=resource==='transformer-notes';
    const searchTitle = notes
      ? (english ? 'How Transformers Work: Interactive Attention and Training Notes' : 'Transformer 工作原理：自注意力、训练与生成互动讲义')
      : page==='basic.html'
        ? (english ? 'Transformer Basics in 3D: Predict the Next Token' : 'Transformer 入门：用三维模型观察下一个词元的预测')
        : (english ? 'Transformer 3D Lab: Visualize Multi-Head Attention and Weights' : 'Transformer 3D 可视化实验台：多头注意力与模型权重');
    html=html.replace(/<title>[^<]*<\/title>/, '<title>'+searchTitle+' · Dr.Jingle</title>');
    html=html.replace('<head>','<head>'+theme+'<script defer src="/harbour/navigation.js"></script>')
      .replace('</head>','<link rel="stylesheet" href="/labs/site-frame.css"></head>')
      .replace('<body>','<body class="'+(notes?'learning-notes':'learning-lab')+'">'+localized)
      .replace('</body>',footer+'</body>');
    html=html.replace(/<meta name="theme-color" content="[^"]+">/,'<meta name="theme-color" content="#faf6ef">');
    writeFileSync(file,html);
  }
}
