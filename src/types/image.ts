export interface ImageResizeBox {
    top: number;
    left: number;
    width: number;
    height: number;
}

export interface ImageValue {
    src: string;
    alt: string;
    width: string;
    height: string;
}

export interface ImageDeleteInfo {
    src: string;
    alt: string;
    width: number;
    height: number;
}

/** A pasted image that could not be uploaded, with the message shown to the user. */
export interface ImageUploadErrorEvent {
    file: File;
    message: string;
}

export type ImagesDeleteHandler = (image: ImageDeleteInfo) => void | Promise<void>;

export type ImageAlignment = 'alignleft' | 'aligncenter' | 'alignright';
export type ImageResizeHandle = 'north-west' | 'north-east' | 'south-west' | 'south-east';
