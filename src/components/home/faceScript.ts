import type { Face } from './HomeFace'

/**
 * Runs before the first paint and shows the second face to somebody whose birthday is on this device. It
 * asks for the same things as getStoredBirthInfo() (a test compares the two), and only ever goes from
 * 'new' to 'back': a visitor the server knows already has the right face.
 */
export const FACE_SCRIPT = `(function(){var h=document.currentScript.parentNode,f='new';function g(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}try{var a=g('destinypal:birthInfo:v1'),b=g('destinypal_user_profile');if(a&&a.birthDate&&a.birthTime&&a.gender||b&&b.birthDate&&b.birthTime&&(b.gender==='Male'||b.gender==='Female'))f='${'back' satisfies Face}'}catch(e){}if(f==='back')h.setAttribute('data-face',f)})()`
