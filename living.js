(() => {
  const find = selector => document.querySelector(selector)
  const all = selector => Array.from(document.querySelectorAll(selector))
  const form = find('#findhome')
  if (form) {
    let index = 0
    const pictures = all('.residence')
    all('.carousel button').forEach((button, i) => button.onclick = () => {
      pictures[index].classList.remove('current')
      index = (index + (i ? 1 : -1) + pictures.length) % pictures.length
      const picture = pictures[index]
      picture.classList.add('current')
      find('.carousel a').href = picture.dataset.path
      find('.carousel a span').textContent = picture.alt
      find('.carousel a small').textContent = picture.dataset.place
      find('#frameNo').textContent = '0'+(index+1)
      find('.rail').style.setProperty('--progress', ((index+1)/pictures.length*100)+'%')
    })
    const d = form.elements.move
    d.min = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
    d.onclick = () => {try{ d.showPicker() }catch{}}
    d.onchange = () => find('#datetext').textContent = d.value ? new Date(d.value+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : 'Select date'
    window.addEventListener('pageshow',d.onchange)
  }
  if (find('#mapmode')) {
    const area = find('#filter-hood'), beds = find('#filter-beds'), button = find('#mapmode')
    const params = new URLSearchParams(location.search)
    for (const [key,elem] of [['area',area],['beds',beds]]) {
      if ([...elem.options].some(v=>v.value===params.get(key))) elem.value = params.get(key)
    }
    function passDate(){
      const value=dsIn ? '?move='+BroadlineRates.toISO(dsIn) : ''
      for (const a of all('#listings a.pcard-a, #listings a.pcard-book, #listings a.pcard')){
        const path=a.getAttribute('href').split('?')[0]
        a.setAttribute('href',path+value)
      }
    }
    new MutationObserver(passDate).observe(find('#ds-label'),{childList:true})
    function tally() {
      const shown = all('.pcard').filter(el=>el.style.display!=='none')
      find('#tally').textContent = shown.length ? shown.length+' home'+(shown.length===1?'':'s') : 'No matching homes'
      find('#resetall').hidden = !(area.value || beds.value || !find('#ds-x').hidden)
      if (typeof L!=='undefined') {
        const visible = new Set(shown.map(el=>el.dataset.bld))
        const points = []
        Object.entries(markers).forEach(([id,marker])=>{
          if (visible.has(id)) {
            if (!map.hasLayer(marker)) marker.addTo(map)
            points.push(marker.getLatLng())
          } else marker.remove()
        })
        if(points.length && find('.with-map')) {
          map.invalidateSize()
          map.fitBounds(points,{padding:[36,36],maxZoom:15,animate:false})
        }
      }
    }
    const results = find('.results')
    const desktop = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)')
    function showMap(expanded) {
      results.classList.toggle('with-map', expanded)
      button.setAttribute('aria-pressed',expanded)
      find('#mapmode span').textContent = expanded?'Hide map':'Show map'
      tally()
    }
    button.onclick = () => showMap(!results.classList.contains('with-map'))
    function defaultMapView() {
      showMap(desktop.matches && typeof L !== 'undefined')
    }
    if (desktop.addEventListener) desktop.addEventListener('change', defaultMapView)
    else desktop.addListener(defaultMapView)
    area.addEventListener('change',tally)
    beds.addEventListener('change',tally)
    new MutationObserver(tally).observe(find('#ds-x'),{attributes:true,attributeFilter:['hidden']})
    find('#resetall').onclick=()=>{area.value=beds.value='';find('#ds-x').click();applyFilters();tally()}
    applyFilters()
    if (/^\d{4}-\d\d-\d\d$/.test(params.get('move')) && new Date(params.get('move')+'T23:59')>=new Date()) dsPick(params.get('move'))
    defaultMapView()
    passDate()
  }
  const requested = new URLSearchParams(location.search).get('move')
  const inquiryDate = find('.inquiry-card [name="move_in"]')
  if(requested && inquiryDate && new Date(requested+'T23:59')>=new Date())inquiryDate.value=requested
  all('.album .gimg').forEach((img,i)=>{
    img.setAttribute('role','button')
    img.tabIndex=0
    img.setAttribute('aria-label','Open photo '+(i+1))
    img.onkeydown = e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click()}}
  })
})()
document.querySelectorAll('[data-photo]').forEach(el=>{
 el.addEventListener('click',()=>openLightbox(Number(el.dataset.photo)))
})
document.querySelectorAll('[data-action]').forEach(el=>{
 el.addEventListener('click',event=>{
  switch(el.dataset.action){
    case 'menu': toggleMenu(); break
    case 'close': closeLightbox(); break
    case 'prev': prevPhoto(); break
    case 'next': nextPhoto(); break
    case 'backdrop': if(event.target===el)closeLightbox(); break
  }
 })
})
