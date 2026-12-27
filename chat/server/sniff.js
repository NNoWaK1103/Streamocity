// Trust the bytes, not the name or header. Anything else downloads as a plain file.
// Takes the first 16 bytes as latin1. The app uses it too, for files only it can decrypt.
export function sniff(head){
 const at=(s,i=0)=>head.startsWith(s,i)
 if(at('\x89PNG\r\n\x1a\n'))return 'image/png'
 if(at('\xff\xd8\xff'))return 'image/jpeg'
 if(at('GIF87a')||at('GIF89a'))return 'image/gif'
 if(at('RIFF')&&at('WEBP',8))return 'image/webp'
 if(at('RIFF')&&at('WAVE',8))return 'audio/wav'
 if(at('ftyp',4))return at('M4A',8)?'audio/mp4':'video/mp4'
 if(at('\x1a\x45\xdf\xa3'))return 'video/webm'
 if(at('OggS'))return 'audio/ogg'
 if(at('ID3')||head.charCodeAt(0)===0xff&&(head.charCodeAt(1)&0xe6)===0xe2)return 'audio/mpeg'
 return 'application/octet-stream'
}
