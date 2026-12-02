import {entries} from './model.mjs';
import {resolveOutlookRef,formatOutlookValue,outlookSnapshot} from './outlook.mjs';

const shown=item=>item.display||formatOutlookValue(item.current,item.unit);
const reading=item=>JSON.stringify({...outlookSnapshot(item),period:item.period??null});
// What a reader would see differently after a release: rows that are new or whose reading, period or reported change moved.
// Refs are the ids the agent analysis cites, so the page resolves each to its live row and link.
export function rowChanges(before,after,catalog){
  const out=[];
  for(const ref of new Set(entries(after,catalog).map(e=>e.metric_id).filter(id=>/^(mu|guidance|eco|outlook)\./.test(id)))){
    const now=resolveOutlookRef(after,ref),old=resolveOutlookRef(before,ref);
    if(!now||now.current===null||now.current===undefined)continue;
    if(!old||old.current===null||old.current===undefined)out.push({ref,was:null});
    else if(reading(old)!==reading(now))out.push({ref,was:shown(old)});
  }
  // A card's reading can change with no row behind it, for example a forecast carried only in the text.
  for(const m of after.metrics){const old=before.metrics.find(x=>x.id===m.id);if(old&&m.interpretation&&old.interpretation!==m.interpretation)out.push({card:m.id});}
  return out;
}
// The latest published research release that moved any row. Daily quote releases are not research.
export function recentChanges(chain,catalog,limit=40){
  for(const {receipt,before,after} of [...chain].reverse()){
    if(receipt.scope==='quote'||receipt.state!=='verified'||receipt.migration||!receipt.completed_at)continue;
    const items=rowChanges(before,after,catalog);
    if(items.length)return {at:receipt.completed_at,revision:after.revision,total:items.length,items:items.slice(0,limit)};
  }
  return null;
}
