import { MotionConfig } from 'motion/react'
import { RouterProvider } from 'react-router/dom'
import { ToastProvider } from '../ui/Toasts'
import { Services } from './Services'
import { UpdatePrompt } from './UpdatePrompt'
import { router } from './routes'

export function App() {
  return (
    // Sheets and toasts drop their movement when the device asks for less motion.
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <UpdatePrompt />
        <Services>
          <RouterProvider router={router} />
        </Services>
      </ToastProvider>
    </MotionConfig>
  )
}
