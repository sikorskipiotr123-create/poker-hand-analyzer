import Analyzer from '../analyzer';
import { homeMetadata } from '../../lib/site-seo';

export const metadata = homeMetadata('en');
export default function Page() { return <Analyzer />; }
