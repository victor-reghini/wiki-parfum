import type { Perfume } from '../../../domain/entities/Perfume';
import nacionalAvatimJson from './nacional/avatim.json';
import nacionalAvonJson from './nacional/avon.json';
import nacionalEudoraJson from './nacional/eudora.json';
import nacionalGranadoJson from './nacional/granado.json';
import nacionalHinodeJson from './nacional/hinode.json';
import nacionalInTheBoxPerfumesJson from './nacional/in-the-box-perfumes.json';
import nacionalJequitiJson from './nacional/jequiti.json';
import nacionalLab8Json from './nacional/lab-8.json';
import nacionalMahoganyJson from './nacional/mahogany.json';
import nacionalNaturaJson from './nacional/natura.json';
import nacionalNuancieloJson from './nacional/nuancielo.json';
import nacionalOBoticarioJson from './nacional/o-boticario.json';
import nacionalParFunJson from './nacional/par-fun.json';
import nacionalPheboJson from './nacional/phebo.json';
import nacionalSacratuJson from './nacional/sacratu.json';
import nacionalTheraCosmeticosJson from './nacional/thera-cosmeticos.json';
import nacionalWepinkJson from './nacional/wepink.json';
import nacionalOutrasMarcasJson from './nacional/outras-marcas.json';
import internacionalArmafJson from './internacional/armaf.json';
import internacionalAzzaroJson from './internacional/azzaro.json';
import internacionalBurberryJson from './internacional/burberry.json';
import internacionalCalvinKleinJson from './internacional/calvin-klein.json';
import internacionalCarolinaHerreraJson from './internacional/carolina-herrera.json';
import internacionalChanelJson from './internacional/chanel.json';
import internacionalDiorJson from './internacional/dior.json';
import internacionalDolceGabbanaJson from './internacional/dolce-gabbana.json';
import internacionalGiorgioArmaniJson from './internacional/giorgio-armani.json';
import internacionalGuerlainJson from './internacional/guerlain.json';
import internacionalHermesJson from './internacional/hermes.json';
import internacionalJeanPaulGaultierJson from './internacional/jean-paul-gaultier.json';
import internacionalLancomeJson from './internacional/lancome.json';
import internacionalLattafaPerfumesJson from './internacional/lattafa-perfumes.json';
import internacionalMaisonFrancisKurkdjianJson from './internacional/maison-francis-kurkdjian.json';
import internacionalMuglerJson from './internacional/mugler.json';
import internacionalParfumsDeMarlyJson from './internacional/parfums-de-marly.json';
import internacionalPradaJson from './internacional/prada.json';
import internacionalRabanneJson from './internacional/rabanne.json';
import internacionalRalphLaurenJson from './internacional/ralph-lauren.json';
import internacionalTomFordJson from './internacional/tom-ford.json';
import internacionalValentinoJson from './internacional/valentino.json';
import internacionalVersaceJson from './internacional/versace.json';
import internacionalVictoriaSSecretJson from './internacional/victoria-s-secret.json';
import internacionalViktorRolfJson from './internacional/viktor-rolf.json';
import internacionalYvesSaintLaurentJson from './internacional/yves-saint-laurent.json';
import internacionalOutrasMarcasJson from './internacional/outras-marcas.json';

export const CATALOG_PERFUMES: readonly Perfume[] = [
  ...(nacionalAvatimJson as unknown as readonly Perfume[]),
  ...(nacionalAvonJson as unknown as readonly Perfume[]),
  ...(nacionalEudoraJson as unknown as readonly Perfume[]),
  ...(nacionalGranadoJson as unknown as readonly Perfume[]),
  ...(nacionalHinodeJson as unknown as readonly Perfume[]),
  ...(nacionalInTheBoxPerfumesJson as unknown as readonly Perfume[]),
  ...(nacionalJequitiJson as unknown as readonly Perfume[]),
  ...(nacionalLab8Json as unknown as readonly Perfume[]),
  ...(nacionalMahoganyJson as unknown as readonly Perfume[]),
  ...(nacionalNaturaJson as unknown as readonly Perfume[]),
  ...(nacionalNuancieloJson as unknown as readonly Perfume[]),
  ...(nacionalOBoticarioJson as unknown as readonly Perfume[]),
  ...(nacionalParFunJson as unknown as readonly Perfume[]),
  ...(nacionalPheboJson as unknown as readonly Perfume[]),
  ...(nacionalSacratuJson as unknown as readonly Perfume[]),
  ...(nacionalTheraCosmeticosJson as unknown as readonly Perfume[]),
  ...(nacionalWepinkJson as unknown as readonly Perfume[]),
  ...(nacionalOutrasMarcasJson as unknown as readonly Perfume[]),
  ...(internacionalArmafJson as unknown as readonly Perfume[]),
  ...(internacionalAzzaroJson as unknown as readonly Perfume[]),
  ...(internacionalBurberryJson as unknown as readonly Perfume[]),
  ...(internacionalCalvinKleinJson as unknown as readonly Perfume[]),
  ...(internacionalCarolinaHerreraJson as unknown as readonly Perfume[]),
  ...(internacionalChanelJson as unknown as readonly Perfume[]),
  ...(internacionalDiorJson as unknown as readonly Perfume[]),
  ...(internacionalDolceGabbanaJson as unknown as readonly Perfume[]),
  ...(internacionalGiorgioArmaniJson as unknown as readonly Perfume[]),
  ...(internacionalGuerlainJson as unknown as readonly Perfume[]),
  ...(internacionalHermesJson as unknown as readonly Perfume[]),
  ...(internacionalJeanPaulGaultierJson as unknown as readonly Perfume[]),
  ...(internacionalLancomeJson as unknown as readonly Perfume[]),
  ...(internacionalLattafaPerfumesJson as unknown as readonly Perfume[]),
  ...(internacionalMaisonFrancisKurkdjianJson as unknown as readonly Perfume[]),
  ...(internacionalMuglerJson as unknown as readonly Perfume[]),
  ...(internacionalParfumsDeMarlyJson as unknown as readonly Perfume[]),
  ...(internacionalPradaJson as unknown as readonly Perfume[]),
  ...(internacionalRabanneJson as unknown as readonly Perfume[]),
  ...(internacionalRalphLaurenJson as unknown as readonly Perfume[]),
  ...(internacionalTomFordJson as unknown as readonly Perfume[]),
  ...(internacionalValentinoJson as unknown as readonly Perfume[]),
  ...(internacionalVersaceJson as unknown as readonly Perfume[]),
  ...(internacionalVictoriaSSecretJson as unknown as readonly Perfume[]),
  ...(internacionalViktorRolfJson as unknown as readonly Perfume[]),
  ...(internacionalYvesSaintLaurentJson as unknown as readonly Perfume[]),
  ...(internacionalOutrasMarcasJson as unknown as readonly Perfume[]),
];
