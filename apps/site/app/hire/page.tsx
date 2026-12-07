import { ProductPage, productMetadata } from '../../components/ProductPage';

export const metadata = productMetadata('hire');

export default function Page() {
  return <ProductPage slug="hire" />;
}
