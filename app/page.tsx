import Analyzer from './analyzer';
import { homeMetadata } from '../lib/site-seo';

export const metadata = homeMetadata('pl');
export default function Page() { return <Analyzer />; }
