import { notFound } from 'next/navigation';
import { Storefront } from '@/components/storefront';
import { services } from '@/lib/services';
import { listings } from '@/lib/listing-store';
import { shop } from '@/lib/catalogue';
import business from '@/lib/business.json';
import { absolute, Breadcrumbs, companyId, JsonLd, pageMetadata } from '@/lib/seo';
import styles from './guide.module.css';

type Props = {params: Promise<{service:string}>};
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(services).map(service => ({service}));

async function guide({params}:Props) {
  const {service} = await params;
  if (!Object.hasOwn(services, service)) notFound();
  return { ...services[service], service, path: '/services/'+service };
}
export async function generateMetadata(props:Props) {
  const g = await guide(props);
  return pageMetadata(g.title+' | Inkbyte', g.summary, g.path, '/assets/campaigns/'+g.image+'.webp', g.title);
}

export default async function Page(props:Props) {
  const g = await guide(props);
  const address = business.address;
  return <>
    <Breadcrumbs trail={[[g.title,g.path]]}/>
    <JsonLd data={{'@type':'Service',name:g.title,description:g.summary,url:absolute(g.path),
      provider:{'@id':companyId,'@type':'LocalBusiness',name:business.name,url:absolute('/'),telephone:business.phone,
        address:{'@type':'PostalAddress',...address}},areaServed:g.service==='customised-gifts-online'?'India':'Bengaluru'}}/>
    <Storefront entries={await listings()} landing={<article className={styles.guide}>
      <header>
        <div><span>{g.label}</span><h1>{g.title}</h1><p>{g.intro}</p>
          <a className="btn" href="/quote">{g.action} →</a>
          <a href={shop(g.category)}>Browse products</a>
        </div>
        <img src={'/assets/campaigns/'+g.image+'.webp'} srcSet={`/assets/campaigns/${g.image}-mobile.webp 768w, /assets/campaigns/${g.image}.webp 1536w`} sizes="(max-width:720px) 95vw, 46vw" width={1536} height={1024} alt="" fetchPriority="high"/>
      </header>
      <div className={styles.choices}>
        {g.choices.map(([slug,title,detail])=><a key={slug} href={shop(slug)}><h2>{title} ↗</h2><p>{detail}</p></a>)}
      </div>
      <div className={styles.bottom}>
        <section><h2>Planning your order</h2>
          {g.tips.map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          {g.service==='employee-welcome-kits'&&<a href="/#/hamper">Build your own kit →</a>}
        </section>
        <aside><h2>Inkbyte in Peenya</h2>
          <p>{address.streetAddress}, {address.addressLocality} {address.postalCode}</p>
          <a href={'tel:'+business.phone}>+91 96067 96764</a> · <a href={business.maps}>Directions ↗</a>
        </aside>
      </div>
    </article>}/>
  </>;
}
