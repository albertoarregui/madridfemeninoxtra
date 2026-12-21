export async function shareImage(blob: Blob, fileName: string, text: string): Promise<string> {
    const file = new File([blob], fileName, { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], text });
        } catch (error) {
            if ((error as Error)?.name !== "AbortError") throw error;
        }
        return "";
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    return "Imagen descargada.";
}
