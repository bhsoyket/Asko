import { Workspace } from '@/components/workspace';
import { Providers } from './providers';

export default function Home() {
  return (
    <Providers>
      <Workspace />
    </Providers>
  );
}
