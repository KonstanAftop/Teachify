// Display-only parser. Never evaluates input or executes user expressions.
function formatMath(source) {
 const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const tokens = String(source).match(/sqrt\b|pi\b|\d+(?:\.\d+)?|[a-zA-Z]+|<=|>=|!=|\+\-|\s+|[^\s]/g)||[];
 let pos=0;
 const symbols={'*':'×','<=':'≤','>=':'≥','!=':'≠','+-':'±',pi:'π'};
 function atom(){
  const t=tokens[pos];if(t===undefined||[')', '/', '*', '^', '=', '<=', '>=', '!='].includes(t))return null;
  if(t==='('){const start=pos++;let inner=sequence(true);if(tokens[pos]!==')'){pos=start+1;return {html:'(',bare:'('}}pos++;return {html:'('+inner+')',bare:inner}}
  if(t==='sqrt'&&tokens[pos+1]==='('){pos++;const group=atom();return {html:'<span class="radical">√<span>'+group.bare+'</span></span>'}}
  pos++;return {html:escape(symbols[t]||t)};
 }
 function powered(){let left=atom();if(!left)return null;if(tokens[pos]==='^'){const start=pos++;let sign='';if(tokens[pos]==='-'){sign='−';pos++}const right=atom();if(right){left={html:left.html+'<sup>'+sign+(right.bare??right.html)+'</sup>'}}else pos=start}return left}
 function fraction(){let left=powered();if(!left)return null;while(pos<tokens.length){const start=pos;while(/^\s+$/.test(tokens[pos]||''))pos++;if(tokens[pos]!=='/'){pos=start;break}pos++;while(/^\s+$/.test(tokens[pos]||''))pos++;let sign='';if(tokens[pos]==='-'){sign='−';pos++}const right=powered();if(!right){pos=start;break}left={html:'<span class="fraction"><span>'+(left.bare??left.html)+'</span><span>'+sign+(right.bare??right.html)+'</span></span>'}}return left}
 function sequence(group=false){let html='';while(pos<tokens.length&&!(group&&tokens[pos]===')')){const t=tokens[pos];if(/^\s+$/.test(t)||['+','-','=','*','/','^',')','<=','>=','!=','<','>','+-'].includes(t)){pos++;html+=escape(symbols[t]||t);continue}const node=fraction();if(node)html+=node.html;else{pos++;html+=escape(t)}}return html}
 return sequence();
}
if(typeof module!=='undefined')module.exports={formatMath};
