// client: fades the page in on client-side navigation (motion); the first load is not animated
"use client";

import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

// Opacity only: a transform or filter here would turn this wrapper into the containing block of the fixed navbar.
let hasMounted = false;

export default function SiteTemplate({ children }: { children: ReactNode }) {
  const [animate] = useState(() => hasMounted);
  useEffect(() => {
    hasMounted = true;
  }, []);
  return (
    <motion.div
      initial={animate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
