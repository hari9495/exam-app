import { ProductPage, productMetadata } from '../../components/ProductPage';

export const metadata = productMetadata('hr');

export default function Page() {
  return <ProductPage slug="hr" />;
}
