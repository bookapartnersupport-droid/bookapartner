/* Book A Partner — Google-free address pin picker.
   Address text is entered manually; coordinates come from a user-selected OSM map pin
   or the browser's geolocation. No Google API key or paid geocoding service is used. */
(function(){
  'use strict';
  var leafletPromise=null;
  var centers={
    Gurgaon:[28.4595,77.0266],
    Delhi:[28.6139,77.2090],
    Noida:[28.5355,77.3910],
    'Gurgaon NCR':[28.4595,77.0266],
    Gurugram:[28.4595,77.0266]
  };
  function loadLeaflet(){
    if(window.L)return Promise.resolve(window.L);
    if(leafletPromise)return leafletPromise;
    leafletPromise=new Promise(function(resolve,reject){
      if(!document.querySelector('link[data-bap-leaflet]')){
        var css=document.createElement('link');
        css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';css.dataset.bapLeaflet='1';
        document.head.appendChild(css);
      }
      var script=document.createElement('script');
      script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.async=true;
      script.onload=function(){window.L?resolve(window.L):reject(new Error('Map library did not initialize.'));};
      script.onerror=function(){reject(new Error('Map tiles could not be loaded. You can still use current location.'));};
      document.head.appendChild(script);
    });
    return leafletPromise;
  }
  function cityCenter(select){
    var value=select&&select.value||'Gurgaon';
    return centers[value]||centers.Gurgaon;
  }
  function setStatus(el,message,isError){
    if(!el)return;
    el.textContent=message;
    el.style.color=isError?'#b42318':'#067647';
  }
  function setup(config){
    var input=document.getElementById(config.input);
    var latInput=document.getElementById(config.lat);
    var lngInput=document.getElementById(config.lng);
    var status=document.getElementById(config.status);
    var city=document.getElementById(config.city);
    if(!input||!latInput||!lngInput||input.dataset.bapPinReady)return;
    input.dataset.bapPinReady='1';
    var oldAutocomplete=document.getElementById(config.autocomplete);
    if(oldAutocomplete)oldAutocomplete.style.display='none';
    input.style.display='';
    var box=document.createElement('div');
    box.className='bap-location-tools';
    box.innerHTML=
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">'+
      '<button type="button" class="bap-location-action" data-action="map">📍 Choose pin on map</button>'+
      '<button type="button" class="bap-location-action secondary" data-action="gps">◎ Use current location</button>'+
      '</div>'+
      '<div class="bap-location-map-wrap" hidden>'+
      '<p style="font-size:12px;color:#667085;margin:8px 0">Tap the map or drag the pin to your exact service/meeting location.</p>'+
      '<div class="bap-location-map" role="application" aria-label="Choose location on map"></div>'+
      '<p style="font-size:11px;color:#667085;margin:5px 0">Map data © OpenStreetMap contributors</p>'+
      '</div>';
    input.insertAdjacentElement('afterend',box);
    var mapWrap=box.querySelector('.bap-location-map-wrap');
    var mapEl=box.querySelector('.bap-location-map');
    var map=null,marker=null;
    function savePoint(lat,lng){
      latInput.value=Number(lat).toFixed(7);
      lngInput.value=Number(lng).toFixed(7);
      setStatus(status,'✓ Map pin saved. Your address and location are ready.',false);
    }
    function placeMarker(lat,lng){
      if(!map)return;
      var point=[Number(lat),Number(lng)];
      if(marker)marker.setLatLng(point);
      else marker=window.L.marker(point,{draggable:true}).addTo(map);
      marker.off('dragend').on('dragend',function(ev){
        var p=ev.target.getLatLng();savePoint(p.lat,p.lng);
      });
      map.setView(point,16);
      savePoint(point[0],point[1]);
    }
    async function showMap(){
      mapWrap.hidden=false;
      try{
        var L=await loadLeaflet();
        if(!map){
          var center=cityCenter(city);
          map=L.map(mapEl).setView(center,12);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
            maxZoom:19,attribution:'&copy; OpenStreetMap contributors'
          }).addTo(map);
          map.on('click',function(ev){placeMarker(ev.latlng.lat,ev.latlng.lng);});
          var existingLat=Number(latInput.value),existingLng=Number(lngInput.value);
          if(latInput.value&&lngInput.value&&Number.isFinite(existingLat)&&Number.isFinite(existingLng))placeMarker(existingLat,existingLng);
        }
        setTimeout(function(){if(map)map.invalidateSize();},120);
      }catch(error){
        setStatus(status,error.message||'Map could not load. Try current location.',true);
      }
    }
    box.querySelector('[data-action="map"]').addEventListener('click',showMap);
    box.querySelector('[data-action="gps"]').addEventListener('click',function(){
      if(!navigator.geolocation){
        setStatus(status,'This browser does not support location access. Choose a pin on the map.',true);return;
      }
      setStatus(status,'Getting your current location…',false);
      navigator.geolocation.getCurrentPosition(async function(pos){
        var p=pos.coords;
        savePoint(p.latitude,p.longitude);
        try{await showMap();if(map)placeMarker(p.latitude,p.longitude);}catch(e){}
      },function(err){
        var msg=err.code===1?'Location permission was denied. Allow location access or choose a pin on the map.':
          err.code===2?'Your current location is unavailable. Choose a pin on the map.':
          'Location request timed out. Choose a pin on the map.';
        setStatus(status,msg,true);
      },{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
    });
    input._bapResetLocation=function(){
      latInput.value='';lngInput.value='';
      if(marker&&map){map.removeLayer(marker);marker=null;}
      mapWrap.hidden=true;
      setStatus(status,'',false);
    };
    input.addEventListener('input',function(){
      if(latInput.value||lngInput.value){
        latInput.value='';lngInput.value='';
        setStatus(status,'Address changed. Please set the map pin again.',true);
      }
    });
  }
  function addStyles(){
    if(document.getElementById('bap-location-picker-styles'))return;
    var style=document.createElement('style');style.id='bap-location-picker-styles';
    style.textContent=
      '.bap-location-action{border:0;border-radius:9px;background:#6428c8;color:#fff;padding:10px 13px;font-weight:700;font-size:13px;cursor:pointer}'+
      '.bap-location-action.secondary{background:#f1eaff;color:#5121a5}'+
      '.bap-location-map-wrap[hidden]{display:none}'+
      '.bap-location-map{height:245px;width:100%;border:1px solid #d7dce5;border-radius:12px;z-index:1;background:#eef2f6}'+
      '.bap-location-tools{width:100%}';
    document.head.appendChild(style);
  }
  function resetPartnerForm(){
    var ids=['partnerName','partnerAge','partnerMobile','partnerCity','partnerArea','partnerGender','partnerRate','partnerAvailability','partnerPhoto','partnerSelfie','partnerTerms','partnerSafety','partnerLocationLat','partnerLocationLng'];
    ids.forEach(function(id){var el=document.getElementById(id);if(!el)return;if(el.type==='checkbox')el.checked=false;else if(el.type==='file'||el.tagName==='INPUT'||el.tagName==='SELECT')el.value='';});
    var area=document.getElementById('partnerArea');
    if(area){area.value='';if(typeof area._bapResetLocation==='function')area._bapResetLocation();}
    var status=document.getElementById('partnerLocationStatus');if(status)status.textContent='';
  }
  function init(){
    addStyles();
    setup({input:'partnerArea',lat:'partnerLocationLat',lng:'partnerLocationLng',status:'partnerLocationStatus',city:'partnerCity',autocomplete:'partnerLocationAutocomplete'});
    setup({input:'location',lat:'locationLat',lng:'locationLng',status:'locationStatus',city:'area',autocomplete:'locationAutocomplete'});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  window.BAP_locationPicker={init:init,resetPartnerForm:resetPartnerForm};
})();