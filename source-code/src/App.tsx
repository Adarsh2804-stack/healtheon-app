import { RouterProvider } from 'react-router-dom'
import { Providers } from './app/providers'
import { router } from './routes'

export default function App() {
  return (
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  )
}
