import r2Service from "../services/r2Service.js";

export const uploadToR2 = r2Service.uploadToR2;
export const uploadDualMediaToR2 = r2Service.uploadDualMediaToR2;
export const deleteFromR2 = r2Service.deleteFromR2;
export const deleteDualFromR2 = r2Service.deleteDualFromR2;
export const replaceInR2 = r2Service.replaceInR2;
export const getPublicUrl = r2Service.getPublicUrl;
export const extractR2KeyFromUrl = r2Service.extractR2KeyFromUrl;
export const resolveMediaFolders = r2Service.resolveMediaFolders;
export const getObjectStream = r2Service.getObjectStream;
export const objectExistsInR2 = r2Service.objectExistsInR2;
export const listR2Objects = r2Service.listR2Objects;
export const isR2Configured = r2Service.isR2Configured;

export default r2Service;
