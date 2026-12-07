import { ProductPage, productMetadata } from '../../components/ProductPage';

export const metadata = productMetadata('assess');

export default function Page() {
  return <ProductPage slug="assess" />;
}
