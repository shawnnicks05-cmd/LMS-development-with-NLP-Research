import "./globals.css";

export const metadata = {
  title: "CourseDesk LMS",
  description: "Course workspace and student concern management prototype.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
