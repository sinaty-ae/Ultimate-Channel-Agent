// Local illustrations for the first draft guide.
window.firstDraftArt=(which,ident)=>{
const D=which==='shoe'?['#583da0','#161434','#cdbbff','#8770ff']:which==='media'?['#196e67','#101e2b','#88f7e0','#30beae']:['#364785','#19122f','#fecea4','#f39f79'];
const lines=Array.from({length:9},(_,i)=>`<path d="M-50 ${175+i*14} Q145 ${85+i*14} 295 ${174+i*11}T680 ${80+i*9}" stroke="white" opacity=".10" fill="none"/>`).join('');
const lace=Array.from({length:6},(_,i)=>`<g transform="translate(${240+i*19},${151+i*10})"><ellipse rx="7" ry="5" fill="#362955"/><path d="M0 0l17-19" stroke="#faf7ff" stroke-width="8" stroke-linecap="round"/></g>`).join('');
const tread=Array.from({length:20},(_,i)=>`<path d="M${112+i*18} ${289+6*Math.sin(i/6)}l-6 10" stroke="#372160" stroke-width="8"/>`).join('');
const shoe=`<ellipse cx="310" cy="324" rx="199" ry="13" fill="#11092f" opacity=".4"/>
<g transform="rotate(-13 303 200) translate(0 -10)">
<path d="M77 259C117 247 214 270 265 271Q429 276 528 241L529 258Q515 288 458 296T278 308L114 303Q83 302 77 259" fill="#261941"/>
${tread}
<path d="M89 215Q113 181 110 147L102 118Q111 86 135 99L170 134Q184 147 207 128L215 93Q224 86 243 102L344 180Q374 202 409 209C465 216 506 218 517 248C459 284 302 290 191 262L85 247Z" fill="url(#shell)" stroke="#eee9ff" stroke-width="2.6"/>
<path d="M117 111L108 83L123 79L135 113" stroke="#86f2d5" stroke-width="6" fill="none"/>
<path d="M106 119Q119 105 145 123L171 138Q191 151 217 121L229 148L187 165L129 139Z" fill="#3c2b64"/>
<path d="M111 155L171 168L225 241L117 234L88 222Z" fill="#7760df"/>
<path d="M143 158L200 173L253 205L239 245L167 236Z" fill="url(#mesh)"/>
<path d="M208 141L234 114L348 189L365 208L334 217Z" fill="#ac98f2"/>
<path d="M244 169Q309 210 347 218L403 223L442 247L237 262L209 223Z" fill="url(#mesh)"/>
<path d="M82 220Q92 185 102 172L156 191L184 238L235 261L156 269L85 249Z" fill="#4a3da2"/>
<path d="M97 193l53 17 20 34-65-5" fill="#a899ff"/>
<path d="M229 235L267 182L291 194L255 242M270 243L306 202L327 214L297 246" fill="#6452d6"/>
<path d="M112 233Q143 207 197 231Q231 249 288 250L361 236Q408 202 449 216Q517 217 521 246L483 264L288 280L154 254L83 241Z" fill="#c6b8ff"/>
<path d="M401 236Q472 219 511 243Q493 252 419 255Z" fill="#efebff"/>
<path d="M74 233Q90 223 174 243C253 270 414 269 509 243Q540 228 528 254C506 281 387 298 296 298L120 292Q72 289 74 233Z" fill="url(#sole)" stroke="#f8f6ff" stroke-width="2"/>
<path d="M82 248L142 257Q160 262 152 275L92 268Z" fill="#6c5dcf"/>
<path d="M94 257L136 265M400 271Q470 266 513 248" fill="none" stroke="#55ddbd" stroke-width="6" stroke-linecap="round"/>
<path d="M177 265Q225 279 330 279" fill="none" stroke="#b09ce5" stroke-width="4" stroke-linecap="round"/>
${lace}</g>`;
const media=`<g transform="translate(120,72) rotate(-7 175 114)"><rect x="-15" y="-19" width="346" height="236" rx="20" fill="#74ead6" opacity=".3" transform="rotate(-7 175 114)"/><rect width="347" height="238" rx="15" fill="#e1fff6"/>
<rect width="347" height="44" rx="15" fill="#a1e5d7"/><path d="M0 27h347v17H0Z" fill="#a1e5d7"/><g fill="#234754"><circle cx="24" cy="23" r="5"/><circle cx="41" cy="23" r="5"/><circle cx="58" cy="23" r="5"/></g>
<rect x="203" y="12" width="126" height="22" rx="11" fill="#f3fffd"/>
<rect x="23" y="65" width="136" height="106" rx="8" fill="#39556c"/><circle cx="123" cy="91" r="12" fill="#ffc48e"/><path d="M23 157L74 96L111 140L124 117L159 159V170H23Z" fill="#5edbc8"/>
<path d="M184 77H321M184 94H271" stroke="#1b3741" stroke-width="8" stroke-linecap="round"/>
<path d="M183 118H319M183 135H314M183 152H280M27 196H317M27 213H235" stroke="#88bab8" stroke-width="6" stroke-linecap="round"/>
<g transform="translate(259 148)"><path d="M46 47L105 111" stroke="#103e4b" stroke-width="24" stroke-linecap="round"/><circle r="71" fill="#0c2537" stroke="#58ebc8" stroke-width="9"/><circle r="58" fill="#0c4351"/><path d="M-26 1L-7 21L31-20" stroke="#85ffe1" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g></g>`;
const city=`<circle cx="350" cy="154" r="87" fill="#ffcc9a"/><circle cx="350" cy="154" r="108" stroke="#ffc49e" fill="none" opacity=".3"/><g fill="#49396b"><path d="M0 212L120 163 210 221 313 190 489 132 621 235V303H0Z" /></g><path d="M0 232L210 183 311 225 500 170 600 222V270H0Z" fill="#271c4b"/>
${Array.from({length:12},(_,i)=>{let H=60+(i*19)%49;return `<g transform="translate(${i*52-12},${269-H})"><path d="M0 0L25 -23L50 0V${H}H0Z" fill="${['#da9278','#cbad8b','#7e79aa','#b66e71'][i%4]}"/><path d="M-3 1L25 -25L52 1" stroke="#242349" stroke-width="7" fill="none"/><path d="M12 13v13m14-13v13m13-13v13M12 40v13m14-13v13m13-13v13" stroke="#282850" stroke-width="7"/></g>`}).join('')}
<path d="M195 266V154H245V266Z" fill="#5d5077"/><path d="M188 155L213 121L219 32L225 121L252 155Z" fill="#1e223f"/><circle cx="220" cy="175" r="12" fill="#fbd1aa"/><path d="M-5 268H605V410H-5Z" fill="#191f43"/>
${Array.from({length:14},(_,i)=>`<path d="M${(i*87)%500} ${278+i*6}h85" stroke="${D[2]}" stroke-linecap="round" stroke-width="3.5" opacity=".48"/>`).join('')}<path fill="#fce8cc" d="M395 280H485L468 298H413Z M437 274V188L391 274Z"/><path d="M445 213L482 274H445Z" fill="#e88075"/>`;
let s=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="380" viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice"><defs>
<radialGradient id="bg" cx=".59" cy=".35" r=".75"><stop stop-color="${D[0]}"/><stop offset="1" stop-color="${D[1]}"/></radialGradient>
<linearGradient id="shell" x2=".2" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfcbff"/></linearGradient>
<linearGradient id="sole" x2=".15" y2="1"><stop stop-color="#fff"/><stop offset=".68" stop-color="#fff"/><stop offset="1" stop-color="#bdb4ee"/></linearGradient>
<pattern id="mesh" patternUnits="userSpaceOnUse" width="7" height="7"><circle cx="3" cy="3" r="1.7" fill="#9b94c7"/></pattern>
<pattern id="dots" patternUnits="userSpaceOnUse" width="18" height="18"><circle cx="3" cy="3" r=".9" fill="#fff"/></pattern>
</defs><rect width="600" height="380" fill="url(#bg)"/><rect width="600" height="380" fill="url(#dots)" opacity=".15"/>
${which==='city'?'':lines}${which==='city'?city:which==='media'?media:shoe}</svg>`;
return s.replace(/id="/g,'id="'+ident+'-').replace(/url\(#/g,'url(#'+ident+'-')
}
