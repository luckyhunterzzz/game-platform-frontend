import { useEffect, useState } from 'react';
import PublicHeroDetailsModal, { type PublicHeroVariantsItem } from '../heroes/admin/PublicHeroDetailsModal';
import type { HeroExpertOpinionPublicResponseDto } from '@/lib/types/hero-expert-opinion';
import { useApi } from '@/lib/use-api';

export default function DefenseHeroModal({slug,ru,close,select}:{
  slug:string; ru:boolean; close:()=>void; select:(slug:string)=>void;
}) {
  const {apiJson}=useApi();
  const locale=ru?'RU':'EN';
  const [variants,setVariants]=useState<PublicHeroVariantsItem>();
  const [failed,setFailed]=useState(false);
  const [opinions,setOpinions]=useState<HeroExpertOpinionPublicResponseDto[] | null>();
  useEffect(()=>{
    const request=new AbortController();
    const options={signal:request.signal};
    const path='/api/v1/public/heroes/'+encodeURIComponent(slug);
    apiJson<PublicHeroVariantsItem>(path+'/variants?language='+locale,options)
      .then(value=>{if(!request.signal.aborted) setVariants(value);})
      .catch(()=>{if(!request.signal.aborted) setFailed(true);});
    apiJson<HeroExpertOpinionPublicResponseDto[]>(path+'/expert-opinions?language='+locale,options)
      .then(value=>{if(!request.signal.aborted) setOpinions(value);})
      .catch(()=>{if(!request.signal.aborted) setOpinions(null);});
    return ()=>request.abort();
  },[apiJson,slug,locale]);
  const h=variants?.currentHero;
  return <PublicHeroDetailsModal open locale={locale} onClose={close} onOpenRelatedHero={select}
    heroVariants={variants??null} heroDetails={h??null}
    heroCard={h?{...h,elementName:h.element?.name??'',rarityName:'',rarityStars:h.rarity?.stars??0,
      heroClassName:h.heroClass?.name??'',manaSpeedName:h.manaSpeed?.name??'',
      familyName:h.family?.name,alphaTalentName:h.alphaTalent?.name}:null}
    loading={!variants&&!failed} error={failed?(ru?'Не удалось загрузить героя':'Failed to load hero'):null}
    heroExpertOpinions={opinions??[]} heroExpertOpinionsLoading={opinions===undefined}
    heroExpertOpinionsError={opinions===null?(ru?'Мнения недоступны':'Opinions unavailable'):null}/>;
}
