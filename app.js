'use strict';
(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const samples = window.ASKLIGHT_SAMPLES;
  let dataset = 'infinigen', index = 0, output = 'R', lang = 'en';
  const t = (en, zh) => lang === 'zh' ? zh : en;
  const datasetNames = {infinigen: 'Infinigen-Light', lsmi: 'LSMI', miiw: 'MIIW'};
  const methodNames = {CCMNet:'CCMNet', 'VLM-CC':'VLM-CC', 'LSMI-U':'LSMI-U', AIDSLOT:'AID', Ours:'AskLight', GT:'Ground truth'};
  const methods = ['CCMNet', 'VLM-CC', 'LSMI-U', 'AIDSLOT', 'Ours', 'GT'];
  const translatable = $$('[data-zh]');
  translatable.forEach(el => {el.dataset.en = el.innerHTML;});
  const lightbox = $('#lightbox');
  function openImage(path, caption) {
    $('#lightbox-image').src = path;
    $('#lightbox-image').alt = caption;
    $('#lightbox-caption').textContent = caption;
    $('#lightbox-original').href = path;
    lightbox.showModal();
    document.body.style.overflow = 'hidden';
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-image]');
    if (button) openImage(button.dataset.image, button.dataset.caption || button.textContent.trim());
  });
  $('#close-lightbox').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('close', () => {document.body.style.overflow = '';});
  lightbox.addEventListener('click', event => {if (event.target === lightbox) {const r=lightbox.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)lightbox.close();}});

  function populateSamples() {
    $('#sample-pages').replaceChildren(...samples[dataset].map((sample, i) => {
      const button = document.createElement('button');
      button.type = 'button';button.textContent = i + 1;
      button.dataset.sampleIndex = i;
      button.addEventListener('click', () => {index=i;updateResults();});
      return button;
    }));
  }
  function updateResults() {
    const sample = samples[dataset][index];
    $('#compare-before').src = sample.images.Input;
    $('#compare-after').src = sample.images.Ours_R;
    $('#case-counter').textContent = `${String(index+1).padStart(2,'0')} / ${samples[dataset].length}`;
    $$('[data-sample-index]').forEach(button => {
      const selected=Number(button.dataset.sampleIndex)===index;
      button.setAttribute('aria-pressed',String(selected));
      button.setAttribute('aria-label',t(`Example ${Number(button.dataset.sampleIndex)+1}`,`示例 ${Number(button.dataset.sampleIndex)+1}`));
    });
    $('#output-description').textContent = output === 'R' ? t('R · White-balanced images', 'R · 白平衡校正图') : t('L · Estimated illumination fields', 'L · 光照场');
    $('#method-grid').replaceChildren(...methods.map(method => {
      const button = document.createElement('button');button.className = `method-tile ${method==='Ours'?'ours':''}`;
      const path = sample.images[`${method}_${output}`];
      button.dataset.image = path;button.dataset.caption = `${datasetNames[dataset]} · ${t('Example','示例')} ${index+1} · ${methodNames[method]} · ${output}`;
      const img = document.createElement('img');img.src = path;img.alt = `${methodNames[method]} ${output === 'L' ? 'illumination' : 'white balance'} result`;img.width=512;img.height=512;
      const caption = document.createElement('span');const name = document.createElement('span');name.textContent = method === 'GT' ? t('Ground truth','真值') : methodNames[method];caption.append(name);
      const metric = sample.metrics?.find(m => m.method === method);
      if (metric && method !== 'GT') {const value = document.createElement('small');value.className='method-mae';value.textContent=`${output} MAE: ${metric[output].toFixed(3)}°`;caption.append(value);}
      button.append(img,caption);return button;
    }));
  }
  $$('[data-dataset]').forEach(button => button.addEventListener('click', () => {
    dataset=button.dataset.dataset;index=0;
    $$('[data-dataset]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    populateSamples();updateResults();
  }));
  $$('[data-output]').forEach(button => button.addEventListener('click', () => {
    output=button.dataset.output;$$('[data-output]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));updateResults();
  }));
  $('#previous').addEventListener('click',()=>{index=(index-1+samples[dataset].length)%samples[dataset].length;updateResults();});
  $('#next').addEventListener('click',()=>{index=(index+1)%samples[dataset].length;updateResults();});
  $('#compare-slider').addEventListener('input', event=>{
    $('#comparison').style.setProperty('--split', `${event.target.value}%`);
    event.target.setAttribute('aria-valuetext',t(`${event.target.value}% input visible`, `显示 ${event.target.value}% 输入图`));
  });

  const annotations = {
    INPUT_sources: ['Source annotations','光源标注','Boxes mark source geometry, not illumination influence.','边界框标注光源几何位置，而非其照明影响范围。'],
    INPUT: ['Mixed-illumination input','混合光照输入','The rendered scene with all light sources active.','所有光源同时开启时的渲染图像。'],
    L: ['Ground-truth illumination L','光照真值 L','A spatial mixture of the source chromaticities.','由各光源色度与其空间贡献加权混合得到的光照场。'],
    R: ['White-balance reference R','白平衡参考 R','The diagonal white-balance reference: R(x) = I(x) / L(x).','对角白平衡模型下的参考：R(x) = I(x) / L(x)。'],
    weight_L0: ['Source L0 · contribution α₀','光源 L0 · 贡献权重 α₀','Continuous spatial weight for source L0. Brighter pixels indicate a larger contribution.','光源 L0 的连续空间权重。像素越亮，光照贡献越大。'],
    weight_L1: ['Source L1 · contribution α₁','光源 L1 · 贡献权重 α₁','Continuous spatial weight for source L1. Brighter pixels indicate a larger contribution.','光源 L1 的连续空间权重。像素越亮，光照贡献越大。'],
    weight_L2: ['Source L2 · contribution α₂','光源 L2 · 贡献权重 α₂','Continuous spatial weight for source L2. Brighter pixels indicate a larger contribution.','光源 L2 的连续空间权重。像素越亮，光照贡献越大。']
  };
  function updateAnnotation(card) {
    const view=card.dataset.activeView || 'INPUT_sources';
    let a=annotations[view];
    if(view.startsWith('weight_L')) {
      const sourceId=view.slice('weight_L'.length);
      a=[`Source L${sourceId} · contribution α${sourceId}`,`光源 L${sourceId} · 贡献权重 α${sourceId}`,`Continuous spatial weight for source L${sourceId}. Brighter pixels indicate a larger contribution.`,`光源 L${sourceId} 的连续空间权重。像素越亮，光照贡献越大。`];
    }
    const path=`${card.dataset.prefix}-${view}.webp`, label=t(a[0],a[1]);
    const image=card.querySelector('.dataset-visual img'), button=card.querySelector('.dataset-main-image');
    image.src=path;image.alt=`${t('Example','示例')} ${card.dataset.example} · ${label}`;
    button.dataset.image=path;button.dataset.caption=`Infinigen-Light · ${t('Example','示例')} ${card.dataset.example} · ${label}`;
    card.querySelector('.annotation-image-label').textContent=label;
  }
  $$('[data-view]').forEach(button=>button.addEventListener('click',()=>{
    const card=button.closest('.dataset-scene');card.dataset.activeView=button.dataset.view;
    [...card.querySelectorAll('[data-view]')].forEach(b=>b.setAttribute('aria-pressed',String(b===button)));updateAnnotation(card);
  }));

  $$('[data-vlm-case]').forEach(button=>button.addEventListener('click',()=>{
    $$('[data-vlm-case]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $$('.vlm-example').forEach(card=>{card.hidden=card.id!==button.getAttribute('aria-controls');});
  }));

  $('#language').addEventListener('click',()=>{
    lang=lang==='en'?'zh':'en';document.documentElement.lang=lang==='en'?'en':'zh-CN';
    translatable.forEach(el=>{el.innerHTML=el.dataset[lang];});
    $('#language').textContent=lang==='en'?'中文':'EN';$('#language').setAttribute('aria-label',t('Switch language to Chinese','Switch language to English'));
    updateResults();$$('.dataset-scene').forEach(updateAnnotation);
  });
  const navLinks=$$('.topbar nav a');
  const navSections=navLinks.map(link=>$(link.hash)).filter(Boolean);
  function updateActiveNav() {
    const boundary=Math.max(110,innerHeight*.24);
    let active=null;
    for(const section of navSections) {
      if(section.getBoundingClientRect().top<=boundary)active=section.id;
      else break;
    }
    navLinks.forEach(link=>{
      const current=link.hash==='#'+active;
      link.classList.toggle('active',current);
      if(current)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  function progress() {
    const max=document.documentElement.scrollHeight-innerHeight;
    $('.reading-progress').style.transform=`scaleX(${max>0?scrollY/max:0})`;
    updateActiveNav();
  }
  addEventListener('scroll',progress,{passive:true});addEventListener('resize',progress);
  if(samples){populateSamples();updateResults();}
  $$('.dataset-scene').forEach(updateAnnotation);progress();
})();
