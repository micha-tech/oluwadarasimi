import { createReadStream } from 'node:fs';
import { stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function diskStorage(config) {
  const path = id => join(config.dataDir,'files',id);
  return {
    put: (asset,data) => writeFile(path(asset.id),data,{flag:'wx',mode:0o600}),
    remove: asset => unlink(path(asset.id)),
    async read(asset,{start,end,head}) {
      try {
        const item = await stat(path(asset.id));
        if (!item.isFile() || item.size !== asset.size) return null;
        return {body:head ? null : createReadStream(path(asset.id),{start,end})};
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    }
  };
}
function s3Storage(config) {
  let sdk;
  async function send(command, input) {
    sdk ??= import('@aws-sdk/client-s3').then(module => ({
      module,
      client:new module.S3Client({
        region:config.s3Region,endpoint:config.s3Endpoint || undefined,
        forcePathStyle:Boolean(config.s3Endpoint),
        requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'
      })
    }));
    const {module,client} = await sdk;
    return client.send(new module[command]({Bucket:config.s3Bucket,...input}),{abortSignal:AbortSignal.timeout(25000)});
  }
  const key = asset => (asset.public_image ? 'covers/' : 'assets/') + asset.id;
  return {
    put: (asset,data) => send('PutObjectCommand',{Key:key(asset),Body:data,ContentType:asset.mime,IfNoneMatch:'*'}),
    remove: asset => send('DeleteObjectCommand',{Key:key(asset)}),
    async read(asset,{start,end,head}) {
      const Key = key(asset);
      try {
        if (head) {
          const metadata = await send('HeadObjectCommand',{Key});
          return metadata.ContentLength === asset.size ? {body:null} : null;
        }
        const object = await send('GetObjectCommand',{Key,Range:`bytes=${start}-${end}`});
        if (!object.Body || object.ContentLength !== end-start+1) {
          object.Body?.destroy();
          return null;
        }
        return {body:object.Body};
      } catch (error) {
        if (error.$metadata?.httpStatusCode === 404) return null;
        throw error;
      }
    }
  };
}
export function createStorage(config) {
  const adapters = {disk:diskStorage(config),s3:config.s3Bucket && s3Storage(config)};
  const adapter = asset => {
    const result = adapters[asset.backend];
    if (!result) throw new Error('The storage backend for this file is not configured.');
    return result;
  };
  return {
    backend:config.s3Bucket ? 's3' : 'disk',
    put: (asset,data) => adapter(asset).put(asset,data),
    remove: asset => adapter(asset).remove(asset),
    read: (asset,range) => adapter(asset).read(asset,range)
  };
}
