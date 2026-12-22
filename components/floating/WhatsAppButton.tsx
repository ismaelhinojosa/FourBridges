"use client"

import { whatsappUrl } from "@/components/whatsapp";
import { useTranslations } from "next-intl";
import { FaWhatsapp } from "react-icons/fa";


export default function WhatsAppButton() {
    const t = useTranslations("contact");


    return (
        <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("button2")}
            className="
                fixed
                bottom-6
                right-6
                z-50
                flex
                size-12 sm:size-16
                items-center
                justify-center
                rounded-full
                bg-[#25D366]
                text-white
                shadow-lg
                transition-all
                duration-300
                hover:scale-110
                hover:shadow-xl">
            <FaWhatsapp size={30}/>
        </a>
    );
}

