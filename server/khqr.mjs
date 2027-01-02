import qrcode from './vendor/qrcode.mjs';

// Validate the amount, dynamic mode and CRC of the exact provider-supplied KHQR.
// This is integrity checking, NOT proof of merchant identity or payment.
export function crc16(bytes){
  let crc=0xffff;
  for(const b of bytes){crc^=b<<8;for(let i=0;i<8;i++)crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xffff;}
  return crc.toString(16).toUpperCase().padStart(4,'0');
}
export function validKhqr(raw,cents){
  if(typeof raw!=='string'||raw.length>2000)return false;
  const bytes=Buffer.from(raw,'utf8'),fields=new Map();
  if(bytes.length>2000||!/^6304[A-F0-9]{4}$/.test(bytes.subarray(-8).toString())||crc16(bytes.subarray(0,-4))!==bytes.subarray(-4).toString())return false;
  for(let i=0;i<bytes.length;){
    const header=bytes.subarray(i,i+4).toString();
    if(!/^\d{4}$/.test(header))return false;
    const tag=header.slice(0,2),len=Number(header.slice(2));
    if(!len||i+4+len>bytes.length||fields.has(tag))return false;
    const value=bytes.subarray(i+4,i+4+len).toString('utf8');
    if(value.includes('\uFFFD'))return false;
    fields.set(tag,value);i+=4+len;
  }
  const amount=fields.get('54')?.match(/^(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/);
  return fields.get('00')==='01'&&fields.get('01')==='12'&&fields.get('53')==='840'&&fields.get('58')==='KH'&&!!amount&&Number(amount[1])*100+Number((amount[2]||'').padEnd(2,'0'))===cents;
}
// Generate the image locally from the exact UTF-8 payload, not a second
// independent image supplied by a provider. Four-module quiet zone.
// Error correction level H (30%) keeps the code scannable behind the small
// centre KHQR badge drawn by the in-app checkout sheet.
qrcode.stringToBytes=s=>Array.from(Buffer.from(s,'utf8'));
export function renderKhqr(raw){
  const qr=qrcode(0,'H');
  qr.addData(raw,'Byte');qr.make();
  return qr.createDataURL(4,16);
}
