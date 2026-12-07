import { chunk, escapeRegExp } from "es-toolkit/compat";
import { errToString } from "@shared/utils/error";
import { AttachmentPreset } from "@shared/types";
import { isInternalUrl } from "@shared/utils/urls";
import attachmentCreator from "@server/commands/attachmentCreator";
import env from "@server/env";
import Logger from "@server/logging/Logger";
import { trace } from "@server/logging/tracing";
import type { User } from "@server/models";
import { Attachment } from "@server/models";
import FileStorage from "@server/storage/files";
import type { APIContext } from "@server/types";
import parseAttachmentIds from "@server/utils/parseAttachmentIds";
import parseImages from "@server/utils/parseImages";

@trace()
export class TextHelper {
  /**
   * Converts attachment urls in documents to signed equivalents that allow
   * direct access without a session cookie.
   *
   * @param text the text, either HTML or Markdown, containing URLs to convert.
   * @param teamId the team context.
   * @param expiresIn the time that signed URLs should expire (in seconds).
   * @param baseUrl optional workspace base URL whose origin may prefix links.
   * @returns the replaced text.
   */
  static async attachmentsToSignedUrls(
    text: string,
    teamId: string,
    expiresIn = 3000,
    baseUrl?: string
  ) {
    const attachmentIds = parseAttachmentIds(text);
    if (!attachmentIds.length) {
      return text;
    }

    const attachments = await Attachment.findAll({
      where: {
        id: attachmentIds,
        teamId,
      },
    });

    const origins = new Set<string>();
    try {
      origins.add(new URL(env.URL).origin);
    } catch (_err) {
      // Ignore invalid env.URL
    }
    if (baseUrl) {
      try {
        origins.add(new URL(baseUrl).origin);
      } catch (_err) {
        // Ignore invalid optional baseUrl
      }
    }

    const originPrefix =
      origins.size > 0
        ? `(?:${Array.from(origins).map(escapeRegExp).join("|")})?`
        : "";
    const basePathPrefix = env.basePath
      ? `(?:${escapeRegExp(env.basePath)})?`
      : "";

    await Promise.all(
      attachments.map(async (attachment) => {
        const signedUrl = await FileStorage.getSignedUrl(
          attachment.key,
          expiresIn
        );

        text = text.replace(
          new RegExp(
            `${originPrefix}${basePathPrefix}${escapeRegExp(attachment.redirectUrl)}`,
            "g"
          ),
          signedUrl
        );
      })
    );
    return text;
  }

  /**
   * Replaces remote and base64 encoded images in the given text with attachment
   * urls and uploads the images to the storage provider.
   *
   * @param ctx The API context
   * @param markdown The text to replace the images in
   * @param user The user context
   * @returns The text with the images replaced
   */
  static async replaceImagesWithAttachments(
    ctx: APIContext,
    markdown: string,
    user: User,
    options: {
      /** If true, only process base64 encoded images */
      base64Only?: boolean;
    } = {}
  ) {
    let output = markdown;
    const images = parseImages(markdown);
    const timeoutPerImage = Math.floor(
      Math.min(env.REQUEST_TIMEOUT / images.length, 10000)
    );
    const chunks = chunk(images, 10);

    for (const chunk of chunks) {
      await Promise.all(
        chunk.map(async (image) => {
          // Skip attempting to fetch images that are not valid urls
          if (!URL.canParse(image.src)) {
            return;
          }

          if (isInternalUrl(image.src)) {
            return;
          }
          if (options.base64Only && !image.src.startsWith("data:")) {
            return;
          }

          try {
            const attachment = await attachmentCreator({
              name: image.alt ?? "image",
              url: image.src,
              preset: AttachmentPreset.DocumentAttachment,
              user,
              fetchOptions: {
                timeout: timeoutPerImage,
              },
              ctx,
            });

            if (attachment) {
              output = output.replace(
                new RegExp(escapeRegExp(image.src), "g"),
                attachment.redirectUrl
              );
            }
          } catch (err) {
            Logger.warn("Failed to download image for attachment", {
              error: errToString(err),
              src: image.src,
            });
          }
        })
      );
    }

    return output;
  }
}
