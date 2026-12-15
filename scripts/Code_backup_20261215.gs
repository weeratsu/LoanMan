/****************************************************************
 * LoanMan - Google Sheets backend (Apps Script web app)
 * แยก Sheet + token ของ LoanMan เอง (ไม่ใช้ร่วมแอปอื่น)
 * Tabs: people, debtors, txns, banks, methods  -> คอลัมน์ A "_json" = ต้นฉบับ (ซ่อน), B.. = อ่านง่าย
 *       meta   -> key | value (JSON)  (เช่น _mod)
 *       public -> ข้อมูลลูกหนี้ที่เข้ารหัสด้วย PIN แล้ว (1 แถว = 1 คน) — อ่านได้โดยไม่ต้องใช้ token
 * SETUP: Sheet ใหม่ -> ใส่ SHEET_ID -> Deploy > Web app (Execute as: Me, Who has access: Anyone)
 *        -> คัดลอก /exec URL ไปใส่ js/config-sheet.js (LoanMan) และ js/lmp-config.js (LoanManPublic)
 * ห้าม push ไฟล์นี้หรือ js/config-sheet.js ขึ้น GitHub (อยู่ใน .gitignore)
 ****************************************************************/
var SHEET_ID    = '1u7Akv_p68ZnCBn7fvfZlbGgiDpBSOuWxcRYI3s90M7U';
var WRITE_TOKEN = 'lm_w_iul5qyGsXYa84gpBxzMkr6p8xsDxfsfp';
var READ_TOKEN  = 'lm_r_EtsXpzr__Z_lh7koh7JjtK3uo00MHW-E';
var TABLES = ['people','debtors','txns','banks','methods','deleted','shares','settings'];

function _ss(){ return SpreadsheetApp.openById(SHEET_ID); }
function _out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function _writeTable(ss,name,arr){
  var sh=ss.getSheetByName(name)||ss.insertSheet(name); sh.clear();
  var keys=[],seen={}; arr.forEach(function(r){Object.keys(r).forEach(function(k){if(k!=='rows'&&!seen[k]){seen[k]=1;keys.push(k);}});});
  var rows=[['_json'].concat(keys)];
  arr.forEach(function(r){var j=JSON.stringify(r); if(j.length>49000) throw new Error('row too large in '+name);
    rows.push([j].concat(keys.map(function(k){var v=r[k]; if(v==null) return ''; if(typeof v==='object') v=JSON.stringify(v); return String(v).slice(0,45000);})));});
  var rg=sh.getRange(1,1,rows.length,rows[0].length); rg.setNumberFormat('@'); rg.setValues(rows);
  sh.setFrozenRows(1); try{sh.hideColumns(1);}catch(e){}
}
function _readTable(ss,name){
  var sh=ss.getSheetByName(name); if(!sh) return [];
  var v=sh.getDataRange().getValues(), out=[];
  for(var r=1;r<v.length;r++){var s=String(v[r][0]||''); if(s) try{out.push(JSON.parse(s));}catch(e){}}
  return out;
}
function _meta(ss){var sh=ss.getSheetByName('meta'),m={}; if(!sh) return m; var v=sh.getDataRange().getValues();
  for(var r=1;r<v.length;r++){ if(v[r][0]) try{m[v[r][0]]=JSON.parse(v[r][1]);}catch(e){} } return m;}
function _setMeta(ss,m){var sh=ss.getSheetByName('meta')||ss.insertSheet('meta'); sh.clear();
  var rows=[['key','value']]; Object.keys(m).forEach(function(k){rows.push([k,JSON.stringify(m[k])]);});
  var rg=sh.getRange(1,1,rows.length,2); rg.setNumberFormat('@'); rg.setValues(rows);}
function _writePublic(ss,items){var sh=ss.getSheetByName('public')||ss.insertSheet('public'); sh.clear();
  var rows=[['item']].concat((items||[]).map(function(x){return [JSON.stringify(x)];}));
  var rg=sh.getRange(1,1,rows.length,1); rg.setNumberFormat('@'); rg.setValues(rows);}

function doGet(e){
  var p=(e&&e.parameter)||{}, ss=_ss();
  try{
    if(p.action==='pub'){   // ลูกหนี้: ได้เฉพาะข้อมูลที่เข้ารหัสแล้ว
      var sh=ss.getSheetByName('public'), items=[];
      if(sh){var v=sh.getDataRange().getValues(); for(var r=1;r<v.length;r++){ if(v[r][0]) try{items.push(JSON.parse(v[r][0]));}catch(x){} }}
      return _out({ok:true,v:1,items:items,at:_meta(ss).pub_at||null});
    }
    if(p.token!==READ_TOKEN && p.token!==WRITE_TOKEN) return _out({ok:false,error:'bad token'});
    var d={}; TABLES.forEach(function(t){d[t]=_readTable(ss,t);}); var m=_meta(ss);
    return _out({ok:true,data:d,mod:m._mod||0});
  }catch(err){ return _out({ok:false,error:String(err)}); }
}
function doPost(e){
  var lock=LockService.getScriptLock(); lock.waitLock(20000);
  try{
    var b=JSON.parse(e.postData.contents);
    if(b.token!==WRITE_TOKEN) return _out({ok:false,error:'bad token'});
    var ss=_ss(), d=b.data||{}, m=_meta(ss);
    if(!d.debtors||!d.debtors.length) return _out({ok:false,error:'empty data - refused'});
    TABLES.forEach(function(t){ if(Array.isArray(d[t])) _writeTable(ss,t,d[t]); });
    m._mod=b.mod||Date.now(); if(b.pub){ _writePublic(ss,b.pub); m.pub_at=new Date().toISOString(); }
    _setMeta(ss,m);
    return _out({ok:true,mod:m._mod});
  }catch(err){ return _out({ok:false,error:String(err)}); }
  finally{ lock.releaseLock(); }
}
