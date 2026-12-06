// utils/useScrollToHash.js
// Makes links like /movies#coming-soon scroll to the element with that id.

import { useEffect } from "react";
import { useLocation } from "react-router";

export function useScrollToHash(ready = true) {
	const { hash, key } = useLocation();

	useEffect(() => {
		if (!ready || !hash) return undefined;

		let id = hash.slice(1);
		try {
			id = decodeURIComponent(id);
		} catch {
			// keep the raw id
		}

		const frame = requestAnimationFrame(() => {
			const target = document.getElementById(id);
			if (target) {
				target.scrollIntoView({ behavior: "smooth", block: "start" });
			} else {
				// Nothing to scroll to (e.g. that section is empty): start at the top.
				window.scrollTo(0, 0);
			}
		});
		return () => cancelAnimationFrame(frame);
	}, [hash, key, ready]);
}
