import path from 'path'
import {postgresAdapter} from '@payloadcms/db-postgres'
import {webpackBundler} from '@payloadcms/bundler-webpack'
import {
    HTMLConverterFeature,
    lexicalEditor,
    LinkFeature,
    RelationshipFeature,
    BlocksFeature
} from "@payloadcms/richtext-lexical";
import {buildConfig} from 'payload/config'
import type {Field} from 'payload/types'
import search from '@payloadcms/plugin-search'
import formBuilder from '@payloadcms/plugin-form-builder'
import seoPlugin from '@payloadcms/plugin-seo'

import Users, {userRoles} from './collections/Users'
import {Navigation} from "./globals/Navigation/Navigation";
import {SiteOptions} from "./globals/SiteOptions";
import {Media} from "./collections/Media";
import {Pages} from "./collections/Pages";
import {Hours} from "./globals/Hours/Hours";
import {Footer} from "./globals/Footer";
import {revalidate} from "./utilities/revalidate";
import payload from "payload";
import {revalidateForm} from "./collections/Forms/hooks/revalidateForm";
import FileUploadBlock from "./blocks/FileUploadBlock";
import {UserUploadedFormDocuments} from "./collections/UserUploadedFormDocuments";
import {Employment} from "./collections/Employment";
import {MuseumCollections} from "./collections/MuseumCollections";
import {ContinuingToImpact} from "./collections/ContinuingToImpact";
import {StudentSpotlight} from "./collections/StudentSpotlight";
import {PassionsForTheProject} from "./collections/PassionsForTheProject";
import {collectionSlugs} from "./blocks/fields/collectionSlugs";
import {Support} from "./collections/Support";
import {EventCollections} from "./collections/Events";
import {fixDuplicationCollectionHook} from "./hooks/fixDuplicationCollectionHook";
import {Calendar} from "./globals/Calendar/Calendar";
import {EventCategories} from "./collections/Events/EventCategories";
import HoursBlock from "./blocks/HoursBlock";
import {Admission} from "./globals/Admission/Admission";
import AdmissionBlock from "./blocks/AdmissionBlock";
import redirects from "@payloadcms/plugin-redirects";
import sendEmail from './hooks/sendEmail';
import {News} from './collections/News';
import {PressRelease} from './collections/PressRelease';
import {Banner} from "./globals/Banner";
import IFrame from "./blocks/IFrame";
import {Modals} from './collections/Modals';
import {isAdmin, isAdminFieldLevel} from "./access/isAdmin";
import {isAdminOrAllowedRoleForm} from "./access/isAdminOrAllowedRoleForm";
import {isAdminOrAllowedRoleFormOrIsPublic} from "./access/isAdminOrAllowedRoleFormOrIsPublic";
import associateFileWithSub from "./hooks/associateFileWithSub";
import { resendFormEmailEndpoint } from './endpoints/resendFormEmail';
import { exportFormSubmissionsEndpoint } from './endpoints/exportFormSubmissions';
import React from 'react';
import ResendEmailButton from './components/ResendEmailButton';
import ExportCSVButton from './components/ExportCSVButton';
import MediaBlock from "./blocks/MediaBlock";
import MailchimpAudienceField from './components/MailchimpAudienceField';
import { mailchimpAudiencesEndpoint } from './endpoints/mailchimpAudiences';
import { sendFormToMailchimp } from './hooks/sendFormToMailchimp';

const mailchimpFieldAccess = {
    read: isAdminFieldLevel,
    create: isAdminFieldLevel,
    update: isAdminFieldLevel,
};

const mailchimpOptInField: Field = {
    name: 'mailchimpOptIn',
    label: 'Mailchimp opt-in checkbox',
    type: 'checkbox',
    access: mailchimpFieldAccess,
    admin: {
        description: 'A checked response to this field allows the submitter to subscribe. Leave the form checkbox optional and unchecked by default.',
    },
};

// @ts-ignore
export default buildConfig({
    admin: {
        user: Users.slug,
        bundler: webpackBundler(),
    },
    cors: [
        process.env.PAYLOAD_PUBLIC_NEXT_URL,
        process.env.PAYLOAD_PUBLIC_SERVER_URL
    ],
    csrf: [
        process.env.PAYLOAD_PUBLIC_NEXT_URL,
        process.env.PAYLOAD_PUBLIC_SERVER_URL
    ],
    rateLimit: {
        max: 50000,
        window: 15 * 60 * 1000,
        trustProxy: true
    },
    editor:
        lexicalEditor({
            features: ({defaultFeatures}) => {
                return [
                    ...defaultFeatures.filter(feature => {
                        return feature.key !== 'upload' && feature.key !== 'checkList'
                    }),
                    LinkFeature({
                        enabledCollections: [...collectionSlugs, "media"],
                        fields: ({defaultFields}) => {
                            return [
                                ...defaultFields,
                                {
                                    name: "autoDownload",
                                    type: "checkbox",
                                    defaultValue: false
                                }
                            ]
                        }
                    }),
                    RelationshipFeature({
                        enabledCollections: collectionSlugs
                    }),
                    HTMLConverterFeature({}),
                    BlocksFeature({
                        blocks: [HoursBlock, AdmissionBlock, IFrame, MediaBlock]
                    })
                ]
            }
        }),
    serverURL:
    process.env.PAYLOAD_PUBLIC_SERVER_URL,
    collections:
        [Users, Media, Pages, Modals, UserUploadedFormDocuments, Employment, MuseumCollections, ContinuingToImpact, StudentSpotlight, PassionsForTheProject, Support, EventCollections, EventCategories, News, PressRelease],
    globals:
        [Navigation, SiteOptions, Hours, Footer, Calendar, Admission, Banner],
    typescript:
        {
            outputFile: path.resolve(__dirname, 'payload-types.ts'),
        }
    ,
    graphQL: {
        schemaOutputFile: path.resolve(__dirname, 'generated-schema.graphql'),
    }
    ,
    plugins: [
        redirects({
            overrides: {
                access: {
                    read: () => true,
                    create: isAdmin(),
                    update: isAdmin(),
                    delete: isAdmin()
                },
            },
            collections: [...collectionSlugs]
        }),
        seoPlugin({
            collections: [
                ...collectionSlugs
            ],
            uploadsCollection: 'media',
            generateTitle: ({doc}) => {
                // @ts-ignore
                if (doc.title.value === "home") {
                    return 'Crazy Horse Memorial®'
                } else {
                    // @ts-ignore
                    return `Crazy Horse Memorial® - ${doc.title.value}`
                }
            },
            // @ts-ignore
            generateDescription: ({doc}) => doc.excerpt.value
        }),
        formBuilder({
            fields: {
                payment: false,
                FileUploadBlock
            },
            formOverrides: {
                access: {
                    read: isAdminOrAllowedRoleFormOrIsPublic(),
                    create: isAdmin(),
                    update: isAdminOrAllowedRoleForm(),
                    delete: isAdmin()
                },
                hooks: {
                    beforeChange: [fixDuplicationCollectionHook],
                    afterChange: [revalidateForm]
                },
                fields: [
                    {
                        name: 'mailchimpAudienceId',
                        label: 'Mailchimp audience',
                        type: 'text',
                        access: mailchimpFieldAccess,
                        admin: { components: { Field: MailchimpAudienceField } },
                    },
                    {
                        name: "showFieldTable",
                        type: "checkbox",
                        defaultValue: true
                    },
                    {
                        name: "allowedRoles",
                        type: "select",
                        options: userRoles,
                        hasMany: true,
                        defaultValue: "admin",
                        access: {
                            read: isAdminFieldLevel,
                            update: isAdminFieldLevel
                        },
                    },
                ]
            },
            formSubmissionOverrides: {
                access: {
                    read: isAdminOrAllowedRoleForm(),
                    create: () => true,
                    update: isAdmin(),
                    delete: isAdminOrAllowedRoleForm()
                },
                hooks: {
                    beforeChange: [
                        (data) => sendEmail(data),
                    ],
                    afterChange: [
                        associateFileWithSub,
                        sendFormToMailchimp,
                    ]
                },
                fields: [
                    {
                        name: 'resendEmailAction',
                        type: 'ui',
                        admin: {
                            position: 'sidebar',
                            components: {
                                Field: ({ field, value }) => {
                                    // In a UI field, we can access the document via props
                                    return <ResendEmailButton collection={{ slug: 'form-submissions' }} />;
                                }
                            },
                        },
                    }
                ],
                admin: {
                    components: {
                        BeforeListTable: [ExportCSVButton]
                    }
                }
            }
        }),
        (config) => ({
            ...config,
            collections: config.collections?.map((collection) => collection.slug === 'forms' ? {
                ...collection,
                fields: collection.fields.map((field) => {
                    if (field.type !== 'blocks' || field.name !== 'fields') return field;

                    return {
                        ...field,
                        blocks: field.blocks.map((block) => block.slug === 'message' ? block : {
                            ...block,
                            fields: [...block.fields, {
                                name: 'mailchimpField',
                                label: 'Map to Mailchimp field',
                                type: 'text',
                                access: mailchimpFieldAccess,
                                admin: {
                                    description: 'Enter EMAIL for the contact address or an audience merge tag such as FNAME. Leave blank to skip this field.',
                                },
                            }, ...(block.slug === 'checkbox' ? [mailchimpOptInField] : [])],
                        }),
                    };
                }),
            } : collection),
        }),
        search({
            searchOverrides: {
                fields: [
                    {
                        name: "searchKeywords",
                        type: "text",
                    }
                ],
                access: {
                    read: () => true,
                    create: isAdmin(),
                    update: isAdmin(),
                    delete: isAdmin()
                },
            },
            collections: collectionSlugs,
            defaultPriorities: {
                pages: 10
            },
            beforeSync: ({originalDoc, searchDoc}) => {

                revalidate({payload, collection: 'search', slug: ""})

                let keywords = originalDoc.excerpt;

                if ("searchKeywords" in originalDoc) {
                    keywords += " " + originalDoc.searchKeywords
                }

                return {
                    ...searchDoc,
                    searchKeywords: keywords,
                };
            }
        })
    ],
    db:
        postgresAdapter({
            pool: {
                connectionString: process.env.DATABASE_URI,
            },
        }),
    endpoints: [
        resendFormEmailEndpoint,
        exportFormSubmissionsEndpoint,
        mailchimpAudiencesEndpoint,
    ],
})
