import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import { TeacherProvider, useTeacher } from './context/TeacherContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import TeacherLogin from './components/TeacherLogin';
import TeacherPortal from './pages/TeacherPortal';

const Gate = () => {
  const { teacher } = useTeacher();
  return teacher ? <TeacherPortal /> : <TeacherLogin />;
};

const Toasts = () => <Toaster theme={useTheme().theme} position="top-center" offset="max(1rem, env(safe-area-inset-top))" />;

function App() {
  return (
    <ThemeProvider>
      <TeacherProvider>
        <BrowserRouter basename={process.env.PUBLIC_URL || ''}>
          <Routes>
            <Route path="*" element={<Gate />} />
          </Routes>
        </BrowserRouter>
        <Toasts />
      </TeacherProvider>
    </ThemeProvider>
  );
}

export default App;
